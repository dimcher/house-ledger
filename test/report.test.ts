import { describe, expect, it } from 'vitest';
import { BUILDING_LIST_ID, CATEGORY_LIST_ID, TAGS_LIST_ID, type Entry, type List } from '../src/shared/model';
import { linesBy, usedLists, receiptFileName, toCsv, totalLine } from '../src/shared/report';
import { addBuilding, addEntry, call, entry, inBuilding, inCategory } from './client';

const shown = (id: string, name: string) => ({ id, name, isHidden: false, parentId: null });
const oneChoice = { allowsMany: false, parentListId: null };
const buildings: List = { ...shown(BUILDING_LIST_ID, 'Building'), ...oneChoice, items: [shown('b', '9459')] };
const categories: List = {
  ...shown(CATEGORY_LIST_ID, 'Category'),
  ...oneChoice,
  items: [shown('h', 'Home'), { ...shown('t', 'Taxes'), isHidden: true }],
};
const lists = [buildings, categories];
const saved = (changes: Partial<Entry>): Entry => ({
  ...entry(),
  id: 'e',
  createdAt: '2026-01-01 00:00:00',
  receipts: [],
  ...changes,
});

describe('report', () => {
  it('splits a building into categories that add up to its total', () => {
    const entries = [
      saved({ labels: inCategory('h'), amountCents: 1000 }),
      saved({ labels: inCategory('h'), amountCents: 300, type: 'refund' }),
      saved({ labels: inCategory('t'), amountCents: 250 }),
      saved({ labels: inCategory(null), amountCents: 5000, type: 'income' }),
      saved({ labels: inCategory('h'), amountCents: null }),
    ];
    expect(linesBy(categories, entries, lists)).toEqual([
      { name: 'Home', spentCents: 700, incomeCents: 0 },
      { name: 'Taxes', spentCents: 250, incomeCents: 0 },
      { name: 'None', spentCents: 0, incomeCents: 5000 },
    ]);
    expect(totalLine(entries)).toEqual({ name: 'Total', spentCents: 950, incomeCents: 5000 });
  });

  it('counts an entry under each of its tags, and shows only lists in use', () => {
    const tags: List = {
      ...shown(TAGS_LIST_ID, 'Tags'),
      allowsMany: true,
      parentListId: null,
      items: [shown('x', 'Tax deductible'), shown('k', 'Kitchen')],
    };
    const entries = [saved({ labels: { [TAGS_LIST_ID]: ['k', 'x'] } }), saved({ labels: { [TAGS_LIST_ID]: ['x'] } })];
    expect(linesBy(tags, entries, [tags]).map((line) => [line.name, line.spentCents])).toEqual([
      ['Tax deductible', 2000],
      ['Kitchen', 1000],
    ]);
    expect(usedLists([...lists, tags], entries)).toEqual([tags]);
    expect(toCsv(entries, [tags])).toContain('"Tax deductible, Kitchen"');
  });

  it('names the receipt file in the CSV exactly as in the zip', () => {
    const receipt = { id: 'abcdef12-3', filename: 'x.jpg', contentType: 'image/jpeg' };
    const item = saved({ vendor: 'Home / Depot', receipts: [receipt], labels: inBuilding('b') });
    expect(receiptFileName(item, receipt)).toBe('2026-05-01_Home-Depot_10.00_abcdef12.jpg');
    expect(toCsv([item], lists)).toContain(receiptFileName(item, receipt));
  });

  it('gives every list its own CSV column, in list order', () => {
    const item = saved({ labels: { ...inBuilding('b'), ...inCategory('t') } });
    const [header, row] = toCsv([item], [categories, buildings]).split('\r\n');
    expect(header).toBe('\uFEFFDate,Type,Amount,Category,Building,Vendor,Description,Receipt files');
    expect(row).toBe('2026-05-01,expense,10.00,Taxes,9459,,,');
  });

  it('escapes quotes and stops text from running as a formula', () => {
    const csv = toCsv([saved({ vendor: '=1+1', description: 'a "b", c' })], lists);
    expect(csv).toContain(`'=1+1,"a ""b"", c"`);
  });

  it('returns every entry of the chosen building and year without deleted ones', async () => {
    const buildingId = await addBuilding('B-report');
    await addEntry({ labels: inBuilding(buildingId) });
    await addEntry({ labels: inBuilding(buildingId), entryDate: '2025-05-01' });
    const { id } = await addEntry({ labels: inBuilding(buildingId) });
    await call('DELETE', `/entries/${id}`);
    const found = await (await call('GET', `/report?labels=${buildingId}&year=2026`)).json<Entry[]>();
    expect(found.length).toBe(1);
  });
});
