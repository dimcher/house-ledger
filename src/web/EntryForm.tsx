import { useState, type FormEvent } from 'react';
import { choose, withItem } from '../shared/choices';
import {
  ENTRY_TYPES,
  type EntryInput,
  type EntryType,
  type List,
  type ListItem,
  type Lists,
  type Receipt,
} from '../shared/model';
import { draftProblem, fillBlanks, toInput, type Draft } from './draft';
import { LabelFields } from './LabelSelects';
import type { PendingReceipt } from './outboxStore';
import { ReceiptPicker } from './ReceiptPicker';
import { SavedReceipts } from './SavedReceipts';
import { forgetShared } from './sharedReceipts';
import { useAddName } from './useAddName';
import { useReceiptReader, type ReaderStatus } from './useReceiptReader';

type Props = {
  initial: Draft;
  takesShared: boolean;
  savedReceipts: Receipt[];
  lists: Lists;
  canReadReceipts: boolean;
  onSave: (input: EntryInput, receipts: PendingReceipt[]) => Promise<void>;
  onListsChanged: () => Promise<void>;
};

function withChoice(draft: Draft, lists: Lists, list: List, item: ListItem): Draft {
  const before = list.allowsMany ? (draft.labels[list.id] ?? []).filter((id) => id !== item.id) : [];
  return { ...draft, labels: choose(withItem(lists, list.id, item), draft.labels, list, [...before, item.id]) };
}

const TYPE_NAMES: Record<EntryType, string> = { expense: 'Expense', income: 'Income', refund: 'Refund' };

const READER_TEXT: Record<ReaderStatus, string> = {
  idle: '',
  reading: 'Reading the receipt… you can keep typing or save now.',
  filled: 'Filled in what the receipt shows. Check it before you save.',
  failed: 'Could not read the receipt. Type the amount yourself.',
};

export function EntryForm(props: Props) {
  const { initial, takesShared, savedReceipts, lists, canReadReceipts, onSave, onListsChanged } = props;
  const [draft, setDraft] = useState(initial);
  const [receipts, setReceipts] = useState<PendingReceipt[]>([]);
  const [problem, setProblem] = useState('');
  const [isReading, setIsReading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const update = (changes: Partial<Draft>) => setDraft((current) => ({ ...current, ...changes }));
  const reader = useReceiptReader(canReadReceipts, (details) => setDraft((current) => fillBlanks(current, details)));

  const pickItem = (list: List, item: ListItem) => setDraft((current) => withChoice(current, lists, list, item));
  const { problem: nameProblem, addName } = useAddName(lists, draft.labels, pickItem, onListsChanged);

  const addReceipts = (added: PendingReceipt[]) => {
    setReceipts((current) => [...current, ...added]);
    const first = added.at(0);
    if (first && draft.amount.trim() === '') void reader.read(first);
  };

  const removeReceipt = (id: string) => {
    setReceipts((current) => current.filter((item) => item.id !== id));
    reader.forget(id);
    void forgetShared([id]);
  };

  const save = async () => {
    setIsSaving(true);
    try {
      await onSave(toInput(draft), receipts);
    } catch {
      setProblem('Could not save on this device. Free some space and try again.');
      setIsSaving(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = draftProblem(draft, receipts.length + savedReceipts.length > 0);
    setProblem(found ?? '');
    if (!found) void save();
  };

  return (
    <form onSubmit={submit}>
      <fieldset disabled={isReading || isSaving}>
        <ReceiptPicker
          receipts={receipts}
          takesShared={takesShared}
          isReading={isReading}
          onReadingChange={setIsReading}
          onAdd={addReceipts}
          onRemove={removeReceipt}
        />
        {reader.status !== 'idle' && (
          <p className="muted" role="status">
            {READER_TEXT[reader.status]}
          </p>
        )}
        <SavedReceipts receipts={savedReceipts} />
        <label>
          Amount
          <input
            className="amount"
            inputMode="decimal"
            placeholder="0.00"
            value={draft.amount}
            onChange={(event) => update({ amount: event.target.value })}
          />
        </label>
        <div className="row wrap">
          <LabelFields
            lists={lists}
            labels={draft.labels}
            onChange={(labels) => update({ labels })}
            onAddNew={addName}
          />
        </div>
        {nameProblem && (
          <p className="problem" role="alert">
            {nameProblem}
          </p>
        )}
        <label>
          Description
          <input
            value={draft.description}
            maxLength={2000}
            onChange={(event) => update({ description: event.target.value })}
          />
        </label>
        <label>
          Vendor
          <input value={draft.vendor} maxLength={200} onChange={(event) => update({ vendor: event.target.value })} />
        </label>
        <div className="row">
          <label>
            Date
            <input
              type="date"
              value={draft.entryDate}
              onChange={(event) => update({ entryDate: event.target.value })}
            />
          </label>
          <label>
            Type
            <select value={draft.type} onChange={(event) => update({ type: event.target.value as EntryType })}>
              {ENTRY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {TYPE_NAMES[type]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {problem && <p className="problem">{problem}</p>}
        <button className="primary">Save</button>
      </fieldset>
    </form>
  );
}
