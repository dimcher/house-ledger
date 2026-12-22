import { useState } from 'react';
import type { Receipt } from '../shared/model';
import { api } from './api';

export function SavedReceipts({ receipts }: { receipts: Receipt[] }) {
  const [shown, setShown] = useState(receipts);
  const [problem, setProblem] = useState('');

  const remove = async (receipt: Receipt) => {
    if (!window.confirm(`Remove ${receipt.filename}?`)) return;
    try {
      await api.removeReceipt(receipt.id);
      setShown((current) => current.filter((item) => item.id !== receipt.id));
    } catch {
      setProblem('Could not remove it. Check your connection.');
    }
  };

  return (
    <ul className="files">
      {shown.map((receipt) => (
        <li key={receipt.id}>
          <a href={`/api/receipts/${receipt.id}`} target="_blank" rel="noreferrer">
            {receipt.filename}
          </a>
          <button type="button" className="link" onClick={() => void remove(receipt)}>
            Remove
          </button>
        </li>
      ))}
      {problem && <li className="problem">{problem}</li>}
    </ul>
  );
}
