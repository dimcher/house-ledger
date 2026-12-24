import { MAX_RECEIPT_BYTES, RECEIPT_TYPES } from '../shared/model';
import type { Bindings } from './env';

type ReceiptUpload = {
  id: string;
  entryId: string;
  filename: string;
  contentType: string;
  bytes: ArrayBuffer;
};
type StoredReceipt = { object_key: string; filename: string; content_type: string };

export function receiptProblem(contentType: string, sizeBytes: number): string | null {
  if (!RECEIPT_TYPES.includes(contentType)) return 'Only photos and PDF files are allowed';
  if (sizeBytes === 0) return 'The file is empty';
  if (sizeBytes > MAX_RECEIPT_BYTES) return 'The file is over 15 MB';
  return null;
}

export async function storeReceipt(env: Bindings, upload: ReceiptUpload): Promise<void> {
  const key = `receipts/${upload.entryId}/${upload.id}`;
  await env.RECEIPTS.put(key, upload.bytes);
  await env.DB.prepare(
    `INSERT INTO receipts (id, entry_id, object_key, filename, content_type, size_bytes)
     VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`,
  )
    .bind(upload.id, upload.entryId, key, upload.filename, upload.contentType, upload.bytes.byteLength)
    .run();
}

export async function readReceipt(env: Bindings, id: string): Promise<Response | null> {
  const row = await env.DB.prepare(
    'SELECT object_key, filename, content_type FROM receipts WHERE id = ? AND deleted_at IS NULL',
  )
    .bind(id)
    .first<StoredReceipt>();
  const file = row && (await env.RECEIPTS.get(row.object_key, 'stream'));
  return file ? new Response(file, { headers: receiptHeaders(row) }) : null;
}

function receiptHeaders(row: StoredReceipt): HeadersInit {
  return {
    'Content-Type': row.content_type,
    'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(row.filename)}`,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, max-age=86400',
  };
}

export async function removeReceipt(env: Bindings, id: string): Promise<void> {
  const row = await env.DB.prepare('SELECT object_key FROM receipts WHERE id = ?')
    .bind(id)
    .first<{ object_key: string }>();
  await env.DB.prepare('UPDATE receipts SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?').bind(id).run();
  if (row) await env.RECEIPTS.delete(row.object_key);
}
