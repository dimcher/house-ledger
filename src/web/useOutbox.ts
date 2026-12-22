import { useCallback, useEffect, useState } from 'react';
import { uploadPending } from './outbox';
import { readPending, type PendingEntry } from './outboxStore';

const RETRY_MS = 30_000;

export function useOutbox(onUploaded: () => void) {
  const [pending, setPending] = useState<PendingEntry[]>([]);
  const [needsSignIn, setNeedsSignIn] = useState(false);

  const refresh = useCallback(async () => setPending(await readPending()), []);

  const upload = useCallback(async () => {
    await refresh();
    const report = await uploadPending();
    await refresh();
    setNeedsSignIn(report.needsSignIn);
    onUploaded();
    return report;
  }, [refresh, onUploaded]);

  useEffect(() => {
    void upload();
    const uploadNow = () => void upload();
    window.addEventListener('online', uploadNow);
    return () => window.removeEventListener('online', uploadNow);
  }, [upload]);

  useEffect(() => {
    if (pending.length === 0) return;
    const timer = setInterval(() => void upload(), RETRY_MS);
    return () => clearInterval(timer);
  }, [pending.length, upload]);

  return { pending, needsSignIn, upload, refresh };
}
