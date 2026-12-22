import { Hono, type Context } from 'hono';
import { z } from 'zod';
import {
  entryFilterSchema,
  entryInputSchema,
  idSchema,
  nameSchema,
  type EntryInput,
  type Features,
} from '../shared/model';
import { finishSignIn, requireUser, startSignIn } from './auth';
import {
  countPossibleDuplicates,
  entryExists,
  findAllEntries,
  findEntries,
  saveEntry,
  setEntryDeleted,
} from './entries';
import type { AppEnv } from './env';
import { isNameTaken, listItemExists, readLists, saveListItem, type ListTable } from './lists';
import { isReadable, readDetails } from './readReceipt';
import { readReceipt, receiptProblem, removeReceipt, storeReceipt } from './receipts';

const app = new Hono<AppEnv>().basePath('/api');

app.get('/sign-in', startSignIn);
app.get('/sign-in/callback', finishSignIn);

app.use('*', requireUser);

app.onError((error, c) => {
  if (error instanceof z.ZodError) return c.json({ error: z.prettifyError(error) }, 400);
  if (error instanceof SyntaxError || error instanceof URIError) return c.json({ error: 'Bad request' }, 400);
  console.error(error);
  return c.json({ error: 'Something went wrong' }, 500);
});

function idParam(c: Context<AppEnv>, name: string): string {
  return idSchema.parse(c.req.param(name));
}

async function hasKnownLabels(db: D1Database, input: EntryInput): Promise<boolean> {
  const [building, category] = await Promise.all([
    listItemExists(db, 'buildings', input.buildingId),
    listItemExists(db, 'categories', input.categoryId),
  ]);
  return building && category;
}

function addListRoutes(table: ListTable) {
  app.put(`/${table}/:id`, async (c) => {
    const item = { id: idParam(c, 'id'), ...nameSchema.parse(await c.req.json()) };
    if (await isNameTaken(c.env.DB, table, item)) return c.json({ error: `"${item.name}" already exists` }, 409);
    await saveListItem(c.env.DB, table, item);
    return c.json(item);
  });
}

app.get('/features', (c) => c.json({ readReceipts: Boolean(c.env.ANTHROPIC_API_KEY) } satisfies Features));
app.get('/lists', async (c) => c.json(await readLists(c.env.DB)));
addListRoutes('buildings');
addListRoutes('categories');

app.get('/entries', async (c) => c.json(await findEntries(c.env.DB, entryFilterSchema.parse(c.req.query()))));

app.get('/report', async (c) => {
  const { building, category, year } = entryFilterSchema.parse(c.req.query());
  return c.json(await findAllEntries(c.env.DB, { building, category, year, view: 'active' }));
});

app.put('/entries/:id', async (c) => {
  const id = idParam(c, 'id');
  const input = entryInputSchema.parse(await c.req.json());
  if (!(await hasKnownLabels(c.env.DB, input))) return c.json({ error: 'Unknown building or category' }, 400);
  await saveEntry(c.env.DB, id, input);
  return c.json({ possibleDuplicates: await countPossibleDuplicates(c.env.DB, id, input) });
});

app.delete('/entries/:id', async (c) => {
  const found = await setEntryDeleted(c.env.DB, idParam(c, 'id'), true);
  return found ? c.body(null, 204) : c.json({ error: 'Not found' }, 404);
});

app.put('/entries/:id/restore', async (c) => {
  const found = await setEntryDeleted(c.env.DB, idParam(c, 'id'), false);
  return found ? c.body(null, 204) : c.json({ error: 'Not found' }, 404);
});

app.put('/entries/:entryId/receipts/:id', async (c) => {
  const entryId = idParam(c, 'entryId');
  const id = idParam(c, 'id');
  const contentType = c.req.header('Content-Type') ?? '';
  const filename = decodeURIComponent(c.req.header('X-Filename') ?? 'receipt').slice(0, 200);
  const bytes = await c.req.arrayBuffer();
  const problem = receiptProblem(contentType, bytes.byteLength);
  if (problem) return c.json({ error: problem }, 400);
  if (!(await entryExists(c.env.DB, entryId))) return c.json({ error: 'Not found' }, 404);
  await storeReceipt(c.env, { id, entryId, filename, contentType, bytes });
  return c.body(null, 204);
});

app.post('/receipts/read', async (c) => {
  const apiKey = c.env.ANTHROPIC_API_KEY;
  if (!apiKey) return c.json({ error: 'Receipt reading is off' }, 404);
  const contentType = c.req.header('Content-Type') ?? '';
  const bytes = await c.req.arrayBuffer();
  const problem = receiptProblem(contentType, bytes.byteLength);
  if (problem) return c.json({ error: problem }, 400);
  if (!isReadable(contentType)) return c.json({ error: 'This kind of file cannot be read' }, 400);
  const details = await readDetails(apiKey, contentType, bytes);
  return details ? c.json(details) : c.json({ error: 'Could not read the receipt' }, 502);
});

app.get('/receipts/:id', async (c) => {
  const receipt = await readReceipt(c.env, idParam(c, 'id'));
  return receipt ?? c.json({ error: 'Not found' }, 404);
});

app.delete('/receipts/:id', async (c) => {
  await removeReceipt(c.env.DB, idParam(c, 'id'));
  return c.body(null, 204);
});

export default app;
