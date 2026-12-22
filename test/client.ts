import { env } from 'cloudflare:workers';
import type { EntryInput, EntryPage } from '../src/shared/model';
import app from '../src/worker/index';

export const newId = () => crypto.randomUUID();

export function call(method: string, path: string, body?: unknown, origin = 'http://localhost') {
  const init = { method, body: body === undefined ? undefined : JSON.stringify(body) };
  return app.request(`${origin}/api${path}`, init, env);
}

export async function addListItem(table: 'buildings' | 'categories', name: string) {
  const id = newId();
  await call('PUT', `/${table}/${id}`, { name });
  return id;
}

export function entry(changes: Partial<EntryInput> = {}): EntryInput {
  return {
    type: 'expense',
    amountCents: 1000,
    entryDate: '2026-05-01',
    vendor: '',
    description: '',
    categoryId: null,
    buildingId: null,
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
