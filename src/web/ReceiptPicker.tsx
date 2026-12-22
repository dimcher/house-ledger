import { useState, type ChangeEvent } from 'react';
import type { PendingReceipt } from './outboxStore';
import { prepareReceipt } from './receiptFile';

type Props = {
  receipts: PendingReceipt[];
  onAdd: (receipts: PendingReceipt[]) => void;
  onRemove: (id: string) => void;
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

export function ReceiptPicker({ receipts, onAdd, onRemove, isReading, onReadingChange }: Props) {
  const [problem, setProblem] = useState('');

  const addFiles = async (files: File[]) => {
    setProblem('');
    onReadingChange(true);
    try {
      onAdd(await Promise.all(files.map(prepareReceipt)));
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Could not read the file');
    } finally {
      onReadingChange(false);
    }
  };

  return (
    <section>
      <div className="row">
        <PickButton text="📷 Take photo" camera onPick={(files) => void addFiles(files)} />
        <PickButton text="Choose file" onPick={(files) => void addFiles(files)} />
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
