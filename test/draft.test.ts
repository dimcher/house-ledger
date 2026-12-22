import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fillBlanks, type Draft } from '../src/web/draft';

const details = { amountCents: 4590, vendor: 'Roof Co', description: 'Roof repair', entryDate: '2026-12-01' };
const empty: Draft = {
  type: 'expense',
  amount: '',
  vendor: '',
  description: '',
  entryDate: '2026-12-22',
  buildingId: null,
  categoryId: null,
};

beforeEach(() => vi.useFakeTimers({ now: new Date(2026, 11, 22, 12) }));
afterEach(() => vi.useRealTimers());

it('fills an empty form from the receipt', () => {
  expect(fillBlanks(empty, details)).toMatchObject({
    amount: '45.90',
    vendor: 'Roof Co',
    description: 'Roof repair',
    entryDate: '2026-12-01',
  });
});

it('keeps everything the person already typed', () => {
  const typed = { ...empty, amount: '50', vendor: 'Me', description: 'Mine', entryDate: '2026-11-05' };
  expect(fillBlanks(typed, details)).toEqual(typed);
});

it('keeps the current date when the receipt has none', () => {
  expect(fillBlanks(empty, { ...details, entryDate: null }).entryDate).toBe('2026-12-22');
});
