import type {
  Entry,
  EntryInput,
  EntryPage,
  Features,
  ListItem,
  ListSettings,
  Lists,
  ReceiptDetails,
  SaveResult,
} from '../shared/model';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export class SignInNeeded extends Error {
  constructor() {
    super('Please sign in again');
  }
}

function needsSignIn(response: Response): boolean {
  return response.type === 'opaqueredirect' || response.status === 401;
}

async function errorFrom(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  return new ApiError(body?.error ?? 'Something went wrong', response.status);
}

async function send(path: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(`/api${path}`, { ...init, redirect: 'manual' });
  if (needsSignIn(response)) throw new SignInNeeded();
  if (!response.ok) throw await errorFrom(response);
  return response;
}

async function getJson<T>(path: string): Promise<T> {
  return (await send(path)).json() as Promise<T>;
}

function put(path: string, body: unknown): Promise<Response> {
  const headers = { 'Content-Type': 'application/json' };
  return send(path, { method: 'PUT', body: JSON.stringify(body), headers });
}

async function putJson<T>(path: string, body: unknown): Promise<T> {
  return (await put(path, body)).json() as Promise<T>;
}

export const api = {
  features: () => getJson<Features>('/features'),
  signOut: () => send('/sign-out', { method: 'POST' }),
  lists: async () => (await getJson<{ lists: Lists }>('/lists')).lists,
  saveList: ({ id, ...list }: ListSettings) => put(`/lists/${id}`, list),
  saveListItem: (listId: string, { id, ...item }: ListItem) => put(`/lists/${listId}/items/${id}`, item),
  orderLists: (ids: string[]) => put('/list-order', { ids }),
  entries: (query: URLSearchParams) => getJson<EntryPage>(`/entries?${query}`),
  report: (query: URLSearchParams) => getJson<Entry[]>(`/report?${query}`),
  receiptFile: async (id: string): Promise<Blob> => (await send(`/receipts/${id}`)).blob(),
  saveEntry: (id: string, input: EntryInput) => putJson<SaveResult>(`/entries/${id}`, input),
  deleteEntry: (id: string) => send(`/entries/${id}`, { method: 'DELETE' }),
  restoreEntry: (id: string) => send(`/entries/${id}/restore`, { method: 'PUT' }),
  readReceipt: async (file: { contentType: string; bytes: ArrayBuffer }, signal: AbortSignal) => {
    const headers = { 'Content-Type': file.contentType };
    const response = await send('/receipts/read', { method: 'POST', body: file.bytes, headers, signal });
    return response.json() as Promise<ReceiptDetails>;
  },
  removeReceipt: (id: string) => send(`/receipts/${id}`, { method: 'DELETE' }),
  uploadReceipt: (
    entryId: string,
    receipt: { id: string; filename: string; contentType: string; bytes: ArrayBuffer },
  ) =>
    send(`/entries/${entryId}/receipts/${receipt.id}`, {
      method: 'PUT',
      body: receipt.bytes,
      headers: { 'Content-Type': receipt.contentType, 'X-Filename': encodeURIComponent(receipt.filename) },
    }),
};
