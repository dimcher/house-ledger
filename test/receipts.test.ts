import { env } from 'cloudflare:workers';
import { expect, it } from 'vitest';
import { addEntry, call, list, newId, upload } from './client';

const photo = new Uint8Array([1, 2, 3]);

it('stores a receipt once even when the upload is retried', async () => {
  const { id: entryId } = await addEntry({ vendor: 'with-receipt' });
  const id = newId();
  expect((await upload(entryId, id, 'image/jpeg', photo)).status).toBe(204);
  expect((await upload(entryId, id, 'image/jpeg', photo)).status).toBe(204);
  expect((await list('?q=with-receipt')).entries[0].receipts).toEqual([
    { id, filename: 'ré.jpg', contentType: 'image/jpeg' },
  ]);
  const response = await call('GET', `/receipts/${id}`);
  expect(response.headers.get('Content-Type')).toBe('image/jpeg');
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(photo);
});

it('rejects file types that could run code', async () => {
  const { id } = await addEntry();
  expect((await upload(id, newId(), 'text/html', photo)).status).toBe(400);
});

it('hides a removed receipt', async () => {
  const { id: entryId } = await addEntry();
  const id = newId();
  await upload(entryId, id, 'application/pdf', photo);
  await call('DELETE', `/receipts/${id}`);
  expect((await call('GET', `/receipts/${id}`)).status).toBe(404);
});

it('does not list a receipt that the storage refused', async () => {
  const { id: entryId } = await addEntry({ vendor: 'storage-full' });
  const fullStorage = { put: () => Promise.reject(new Error('storage limit reached')) };
  const response = await upload(entryId, newId(), 'image/jpeg', photo, { ...env, RECEIPTS: fullStorage });
  expect(response.status).toBe(500);
  expect((await list('?q=storage-full')).entries[0].receipts).toEqual([]);
});
