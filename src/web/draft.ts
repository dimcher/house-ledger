import type { Entry, EntryInput, ReceiptDetails } from '../shared/model';
import { centsToInput, parseAmountToCents } from '../shared/money';
import { readLastLabels } from './lastUsed';

export type Draft = Omit<EntryInput, 'amountCents'> & { amount: string };

function today(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function blankDraft(): Draft {
  return { type: 'expense', amount: '', entryDate: today(), vendor: '', description: '', ...readLastLabels() };
}

export function draftFrom(entry: Entry): Draft {
  const { type, entryDate, vendor, description, buildingId, categoryId } = entry;
  return { type, entryDate, vendor, description, buildingId, categoryId, amount: centsToInput(entry.amountCents) };
}

export function copyOf(entry: Entry): Draft {
  return { ...draftFrom(entry), entryDate: today() };
}

export function fillBlanks(draft: Draft, details: ReceiptDetails): Draft {
  const hasDefaultDate = draft.entryDate === today();
  return {
    ...draft,
    amount: draft.amount || centsToInput(details.amountCents),
    vendor: draft.vendor || details.vendor,
    description: draft.description || details.description,
    entryDate: (hasDefaultDate && details.entryDate) || draft.entryDate,
  };
}

export function draftProblem(draft: Draft, hasReceipt: boolean): string | null {
  if (!draft.entryDate) return 'Pick a date';
  if (draft.amount.trim() === '') return hasReceipt ? null : 'Add an amount or a receipt';
  return parseAmountToCents(draft.amount) === null ? 'Check the amount, for example 45.90' : null;
}

export function toInput({ amount, ...rest }: Draft): EntryInput {
  return { ...rest, amountCents: parseAmountToCents(amount) };
}
