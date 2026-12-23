import { useEffect, useEffectEvent, useState, type ChangeEvent } from 'react';
import type { PendingReceipt } from './outboxStore';
import { prepareReceipt } from './receiptFile';
import { prepareShared, readShared, type SharedFile } from './sharedReceipts';

type Props = {
  receipts: PendingReceipt[];
  onAdd: (receipts: PendingReceipt[]) => void;
  onRemove: (id: string) => void;
  takesShared: boolean;
  isReading: boolean;
  onReadingChange: (isReading: boolean) => void;
};

function PickButton({ text, camera, onPick }: { text: string; camera?: boolean; onPick: (files: File[]) => void }) {
  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    onPick([...(event.target.files ?? [])]);
    event.target.value = '';
  };
  const accept = camera ? 'image/*' : 'image/*,application/pdf';
  return (
    <label className="pick">
      {text}
      <input
        type="file"
        accept={accept}
        capture={camera ? 'environment' : undefined}
        multiple={!camera}
        onChange={pick}
      />
    </label>
  );
}

export function ReceiptPicker({ receipts, onAdd, onRemove, takesShared, isReading, onReadingChange }: Props) {
  const [problem, setProblem] = useState('');

  const attach = async (prepared: Promise<PendingReceipt>[]) => {
    setProblem('');
    onReadingChange(true);
    try {
      onAdd(await Promise.all(prepared));
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Could not read the file');
    } finally {
      onReadingChange(false);
    }
  };

  const addFiles = (files: File[]) => void attach(files.map(prepareReceipt));
  const attachShared = useEffectEvent((shared: SharedFile[]) => void attach(shared.map(prepareShared)));

  useEffect(() => {
    if (!takesShared) return;
    let isCurrent = true;
    const pickUp = (shared: SharedFile[]) => {
      if (isCurrent && shared.length > 0) attachShared(shared);
    };
    readShared().then(pickUp, () => undefined);
    return () => {
      isCurrent = false;
    };
  }, [takesShared]);

  return (
    <section>
      <div className="row">
        <PickButton text="📷 Take photo" camera onPick={addFiles} />
        <PickButton text="Choose file" onPick={addFiles} />
      </div>
      {isReading && <p className="muted">Reading the file…</p>}
      {problem && <p className="problem">{problem}</p>}
      <ul className="files">
        {receipts.map((receipt) => (
          <li key={receipt.id}>
            {receipt.filename}
            <button type="button" className="link" onClick={() => onRemove(receipt.id)}>
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
