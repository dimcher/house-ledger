import { describe, expect, it } from 'vitest';
import type { Entry } from '../src/shared/model';
import { linesBy, receiptFileName, toCsv, totalLine } from '../src/shared/report';
import { addEntry, addListItem, call, entry } from './client';

const lists = {
  buildings: [{ id: 'b', name: '9459' }],
  categories: [
    { id: 'h', name: 'Home' },
    { id: 't', name: 'Taxes' },
  ],
};
const saved = (changes: Partial<Entry>): Entry => ({ ...entry(), id: 'e', receipts: [], ...changes });

describe('report', () => {
  it('splits a building into categories that add up to its total', () => {
    const entries = [
      saved({ categoryId: 'h', amountCents: 1000 }),
      saved({ categoryId: 'h', amountCents: 300, type: 'refund' }),
      saved({ categoryId: 't', amountCents: 250 }),
      saved({ categoryId: null, amountCents: 5000, type: 'income' }),
      saved({ categoryId: 'h', amountCents: null }),
    ];
    expect(linesBy('categoryId', entries, lists.categories, 'None')).toEqual([
      { name: 'Home', spentCents: 700, incomeCents: 0 },
      { name: 'Taxes', spentCents: 250, incomeCents: 0 },
      { name: 'None', spentCents: 0, incomeCents: 5000 },
    ]);
    expect(totalLine(entries)).toEqual({ name: 'Total', spentCents: 950, incomeCents: 5000 });
  });

  it('names the receipt file in the CSV exactly as in the zip', () => {
    const receipt = { id: 'abcdef12-3', filename: 'x.jpg', contentType: 'image/jpeg' };
    const item = saved({ vendor: 'Home / Depot', receipts: [receipt], buildingId: 'b' });
    expect(receiptFileName(item, receipt)).toBe('2026-05-01_Home-Depot_10.00_abcdef12.jpg');
    expect(toCsv([item], lists)).toContain(receiptFileName(item, receipt));
  });

  it('escapes quotes and stops text from running as a formula', () => {
    const csv = toCsv([saved({ vendor: '=1+1', description: 'a "b", c' })], lists);
    expect(csv).toContain(`'=1+1,"a ""b"", c"`);
  });

  it('returns every entry of the chosen building and year without deleted ones', async () => {
    const buildingId = await addListItem('buildings', 'B-report');
    await addEntry({ buildingId });
    await addEntry({ buildingId, entryDate: '2025-05-01' });
    const { id } = await addEntry({ buildingId });
    await call('DELETE', `/entries/${id}`);
    const found = await (await call('GET', `/report?building=${buildingId}&year=2026`)).json<Entry[]>();
    expect(found.length).toBe(1);
  });
});
