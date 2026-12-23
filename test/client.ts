import { env } from 'cloudflare:workers';
import { BUILDING_LIST_ID, CATEGORY_LIST_ID, type EntryInput, type EntryPage } from '../src/shared/model';
import app from '../src/worker/index';

export const newId = () => crypto.randomUUID();

export function call(method: string, path: string, body?: unknown, origin = 'http://localhost') {
  const init = { method, body: body === undefined ? undefined : JSON.stringify(body) };
  return app.request(`${origin}/api${path}`, init, env);
}

export async function addItem(listId: string, name: string, parentId: string | null = null) {
  const id = newId();
  await call('PUT', `/lists/${listId}/items/${id}`, { name, parentId });
  return id;
}

export const addBuilding = (name: string) => addItem(BUILDING_LIST_ID, name);
export const addCategory = (name: string) => addItem(CATEGORY_LIST_ID, name);
export const inBuilding = (id: string | null) => ({ [BUILDING_LIST_ID]: id === null ? [] : [id] });
export const inCategory = (id: string | null) => ({ [CATEGORY_LIST_ID]: id === null ? [] : [id] });

export async function addList(name: string) {
  const id = newId();
  await call('PUT', `/lists/${id}`, { name });
  return id;
}

export function entry(changes: Partial<EntryInput> = {}): EntryInput {
  return {
    type: 'expense',
    amountCents: 1000,
    entryDate: '2026-05-01',
    vendor: '',
    description: '',
    labels: {},
    ...changes,
  };
}

export async function addEntry(changes: Partial<EntryInput> = {}) {
  const id = newId();
  const response = await call('PUT', `/entries/${id}`, entry(changes));
  return { id, response };
}

export async function list(query = ''): Promise<EntryPage> {
  return (await call('GET', `/entries${query}`)).json();
}

export function upload(
  entryId: string,
  id: string,
  contentType: string,
  bytes: Uint8Array<ArrayBuffer>,
  bindings: object = env,
) {
  const init = { method: 'PUT', body: bytes, headers: { 'Content-Type': contentType, 'X-Filename': 'r%C3%A9.jpg' } };
  return app.request(`http://localhost/api/entries/${entryId}/receipts/${id}`, init, bindings);
}
