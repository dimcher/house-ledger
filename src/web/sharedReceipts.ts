import type { PendingReceipt } from './outboxStore';
import { prepareReceipt } from './receiptFile';

export type SharedFile = { id: string; file: File };

/** The cache name, the address and the file name header must match public/share-target.js. */
const CACHE = 'shared-receipts';
const ADDRESS = '/shared/';

async function toSharedFile(cache: Cache, request: Request): Promise<SharedFile | null> {
  const response = await cache.match(request);
  if (!response) return null;
  const blob = await response.blob();
  const name = decodeURIComponent(response.headers.get('X-Filename') ?? '') || 'receipt';
  const type = response.headers.get('Content-Type') ?? blob.type;
  return { id: new URL(request.url).pathname.slice(ADDRESS.length), file: new File([blob], name, { type }) };
}

export async function readShared(): Promise<SharedFile[]> {
  const cache = await caches.open(CACHE);
  const found = await Promise.all((await cache.keys()).map((request) => toSharedFile(cache, request)));
  return found.filter((item) => item !== null);
}

/** A shared file stays on the device until its entry is saved, so a second share cannot lose the first. */
export async function forgetShared(ids: string[]): Promise<void> {
  const cache = await caches.open(CACHE);
  await Promise.all(ids.map((id) => cache.delete(ADDRESS + id)));
}

export async function prepareShared({ id, file }: SharedFile): Promise<PendingReceipt> {
  try {
    return { ...(await prepareReceipt(file)), id };
  } catch (error) {
    await forgetShared([id]);
    throw error;
  }
}
