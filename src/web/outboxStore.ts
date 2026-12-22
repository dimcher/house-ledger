import type { EntryInput } from '../shared/model';

export type PendingReceipt = { id: string; filename: string; contentType: string; bytes: ArrayBuffer };
export type PendingEntry = {
  id: string;
  revision: string;
  input: EntryInput;
  receipts: PendingReceipt[];
  problem?: string;
};

const STORE = 'pending';

function asPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function openDatabase(): Promise<IDBDatabase> {
  const request = indexedDB.open('house-ledger', 1);
  request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
  return asPromise(request);
}

function whenDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}

async function change(work: (store: IDBObjectStore) => Promise<void>): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction(STORE, 'readwrite');
  const done = whenDone(transaction);
  await Promise.all([work(transaction.objectStore(STORE)), done]);
  database.close();
}

export async function readPending(): Promise<PendingEntry[]> {
  const database = await openDatabase();
  const items = await asPromise(database.transaction(STORE).objectStore(STORE).getAll() as IDBRequest<PendingEntry[]>);
  database.close();
  return items;
}

/** Receipts still waiting from an earlier save of the same entry must survive a second save. */
export function addPending(item: PendingEntry): Promise<void> {
  return change(async (store) => {
    const earlier = await asPromise(store.get(item.id) as IDBRequest<PendingEntry | undefined>);
    await asPromise(store.put({ ...item, receipts: [...(earlier?.receipts ?? []), ...item.receipts] }));
  });
}

/** A newer save made during the upload has another revision and must stay in the queue. */
export function finishPending(item: PendingEntry): Promise<void> {
  return change(async (store) => {
    const current = await asPromise(store.get(item.id) as IDBRequest<PendingEntry | undefined>);
    if (current?.revision === item.revision) await asPromise(store.delete(item.id));
  });
}

export function markProblem(item: PendingEntry, problem: string): Promise<void> {
  return change(async (store) => {
    const current = await asPromise(store.get(item.id) as IDBRequest<PendingEntry | undefined>);
    if (current?.revision === item.revision) await asPromise(store.put({ ...current, problem }));
  });
}

export function discardPending(id: string): Promise<void> {
  return change(async (store) => {
    await asPromise(store.delete(id));
  });
}
