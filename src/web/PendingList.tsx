import { formatCents } from '../shared/money';
import { discardPending, type PendingEntry } from './outboxStore';

type Props = { items: PendingEntry[]; onRetry: () => void; onChanged: () => void };

function titleOf({ input }: PendingEntry): string {
  const amount = input.amountCents === null ? 'Receipt' : formatCents(input.amountCents);
  return [amount, input.description || input.vendor].filter(Boolean).join(' · ');
}

export function PendingList({ items, onRetry, onChanged }: Props) {
  if (items.length === 0) return null;

  const discard = async (item: PendingEntry) => {
    if (!window.confirm('Throw away this entry and its photos?')) return;
    await discardPending(item.id);
    onChanged();
  };

  return (
    <section className="pending" role="status">
      <strong>Not uploaded yet: {items.length}</strong>
      <button className="link" onClick={onRetry}>
        Try now
      </button>
      <ul className="files">
        {items.map((item) => (
          <li key={item.id}>
            {titleOf(item)}
            {item.problem && (
              <>
                <span className="problem">{item.problem}</span>
                <button className="link" onClick={() => void discard(item)}>
                  Throw away
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
