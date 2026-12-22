import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReceiptDetails } from '../shared/model';
import { api } from './api';
import type { PendingReceipt } from './outboxStore';

export type ReaderStatus = 'idle' | 'reading' | 'filled' | 'failed';
type Job = { receiptId: string; controller: AbortController };

export function useReceiptReader(isEnabled: boolean, onRead: (details: ReceiptDetails) => void) {
  const [status, setStatus] = useState<ReaderStatus>('idle');
  const job = useRef<Job | null>(null);

  const stop = useCallback(() => {
    job.current?.controller.abort();
    job.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const read = async (receipt: PendingReceipt) => {
    if (!isEnabled) return;
    stop();
    const current = { receiptId: receipt.id, controller: new AbortController() };
    job.current = current;
    setStatus('reading');
    const details = await api.readReceipt(receipt, current.controller.signal).catch(() => null);
    if (job.current !== current) return;
    job.current = null;
    if (details) onRead(details);
    setStatus(details ? 'filled' : 'failed');
  };

  const forget = (receiptId: string) => {
    if (job.current?.receiptId !== receiptId) return;
    stop();
    setStatus('idle');
  };

  return { status, read, forget };
}
