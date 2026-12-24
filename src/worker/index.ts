import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { idSchema, itemSchema, listOrderSchema, listSchema, type Features } from '../shared/model';
import { finishSignIn, requireUser, signOut, startSignIn } from './auth';
import {
  countPossibleDuplicates,
  entryExists,
  findAllEntries,
  findEntries,
  saveEntry,
  setEntryDeleted,
} from './entries';
import type { AppEnv } from './env';
import {
  areValidLabels,
  canBeParentList,
  itemNameProblem,
  listNameProblem,
  orderLists,
  readLists,
  saveList,
  saveListItem,
} from './lists';
import { OLD_LIST_IDS, parseEntry, parseFilter, toOldLists, withOldFields } from './oldApp';
import { isReadable, readDetails } from './readReceipt';
import { readReceipt, receiptProblem, removeReceipt, storeReceipt } from './receipts';

const app = new Hono<AppEnv>().basePath('/api');

app.get('/sign-in', startSignIn);
app.get('/sign-in/callback', finishSignIn);
app.post('/sign-out', signOut);

app.use('*', async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  c.header(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://accounts.google.com",
  );
});

app.get('/health', async (c) => {
  const checks: Record<string, boolean> = {};
  try {
    await c.env.DB.prepare('SELECT 1').first();
    checks.db = true;
  } catch {
    checks.db = false;
  }
  try {
    await c.env.RECEIPTS.get('__health__');
    checks.kv = true;
  } catch {
    checks.kv = false;
  }
  return c.json({ ok: Object.values(checks).every(Boolean), checks, readReceipts: Boolean(c.env.ANTHROPIC_API_KEY) });
});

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

async function putListItem(c: Context<AppEnv>, listId: string): Promise<Response> {
  const item = { id: idParam(c, 'id'), ...itemSchema.parse(await c.req.json()) };
  const problem = await itemNameProblem(c.env.DB, listId, item);
  if (problem) return c.json({ error: problem }, 409);
  return (await saveListItem(c.env.DB, listId, item)) ? c.json(item) : c.json({ error: 'Not found' }, 404);
}

app.get('/features', (c) => c.json({ readReceipts: Boolean(c.env.ANTHROPIC_API_KEY) } satisfies Features));

app.get('/lists', async (c) => {
  const lists = await readLists(c.env.DB);
  return c.json({ lists, ...toOldLists(lists) });
});

app.put('/list-order', async (c) => {
  await orderLists(c.env.DB, listOrderSchema.parse(await c.req.json()).ids);
  return c.body(null, 204);
});

app.put('/lists/:id', async (c) => {
  const list = { id: idParam(c, 'id'), ...listSchema.parse(await c.req.json()) };
  const problem = await listNameProblem(c.env.DB, list);
  if (problem) return c.json({ error: problem }, 409);
  if (list.parentListId && !(await canBeParentList(c.env.DB, list.parentListId))) {
    return c.json({ error: 'A list can only go under a list with one choice' }, 400);
  }
  await saveList(c.env.DB, list);
  return c.json(list);
});

app.put('/lists/:listId/items/:id', (c) => putListItem(c, idParam(c, 'listId')));
app.put('/buildings/:id', (c) => putListItem(c, OLD_LIST_IDS.buildings));
app.put('/categories/:id', (c) => putListItem(c, OLD_LIST_IDS.categories));

app.get('/entries', async (c) => {
  const page = await findEntries(c.env.DB, parseFilter(c.req.query()));
  return c.json({ ...page, entries: page.entries.map(withOldFields) });
});

app.get('/report', async (c) => {
  const { labels, year } = parseFilter(c.req.query());
  const entries = await findAllEntries(c.env.DB, { labels, year, view: 'active' });
  return c.json(entries.map(withOldFields));
});

app.put('/entries/:id', async (c) => {
  const id = idParam(c, 'id');
  const input = parseEntry(await c.req.json());
  if (!(await areValidLabels(c.env.DB, input.labels))) return c.json({ error: 'Unknown name from a list' }, 400);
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
  const details = await readDetails(apiKey, contentType, bytes, c.env.RECEIPTS);
  return details ? c.json(details) : c.json({ error: 'Could not read the receipt' }, 502);
});

app.get('/receipts/:id', async (c) => {
  const receipt = await readReceipt(c.env, idParam(c, 'id'));
  return receipt ?? c.json({ error: 'Not found' }, 404);
});

app.delete('/receipts/:id', async (c) => {
  await removeReceipt(c.env, idParam(c, 'id'));
  return c.body(null, 204);
});

export default app;
