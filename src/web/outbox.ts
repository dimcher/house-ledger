import type { EntryInput } from '../shared/model';
import { api, ApiError, SignInNeeded } from './api';
import {
  addPending,
  finishPending,
  markProblem,
  readPending,
  type PendingEntry,
  type PendingReceipt,
} from './outboxStore';

export type UploadReport = { duplicateIds: string[]; needsSignIn: boolean };

let running: Promise<UploadReport> | null = null;

export function queueEntry(id: string, input: EntryInput, receipts: PendingReceipt[]): Promise<void> {
  return addPending({ id, input, receipts, revision: crypto.randomUUID() });
}

async function uploadOne(item: PendingEntry): Promise<boolean> {
  const { possibleDuplicates } = await api.saveEntry(item.id, item.input);
  for (const receipt of item.receipts) await api.uploadReceipt(item.id, receipt);
  await finishPending(item);
  return possibleDuplicates > 0;
}

function isRejected(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status < 500;
}

async function uploadAll(): Promise<UploadReport> {
  const report: UploadReport = { duplicateIds: [], needsSignIn: false };
  for (const item of await readPending()) {
    try {
      if (await uploadOne(item)) report.duplicateIds.push(item.id);
    } catch (error) {
      if (isRejected(error)) {
        await markProblem(item, error.message);
        continue;
      }
      report.needsSignIn = error instanceof SignInNeeded;
      break;
    }
  }
  return report;
}

/** A call made during an upload waits for it and runs again, so an entry queued meanwhile is not left behind. */
export async function uploadPending(): Promise<UploadReport> {
  while (running) await running;
  running = uploadAll().finally(() => {
    running = null;
  });
  return running;
}
