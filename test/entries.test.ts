import { describe, expect, it } from 'vitest';
import { addBuilding, addCategory, addEntry, call, entry, inBuilding, inCategory, list, newId } from './client';

describe('entries', () => {
  it('shows every expense of a building across all categories', async () => {
    const building = await addBuilding('B-across');
    const other = await addBuilding('B-other');
    const home = await addCategory('C-home');
    const taxes = await addCategory('C-taxes');
    await addEntry({ labels: { ...inBuilding(building), ...inCategory(home) }, amountCents: 1000 });
    await addEntry({ labels: { ...inBuilding(building), ...inCategory(taxes) }, amountCents: 2550 });
    await addEntry({ labels: { ...inBuilding(other), ...inCategory(home) }, amountCents: 9900 });

    const page = await list(`?labels=${building}`);
    expect(page.count).toBe(2);
    expect(page.totals.expense).toBe(3550);
    expect((await list(`?labels=${building},${home}`)).totals.expense).toBe(1000);
  });

  it('keeps income and refunds in their own totals', async () => {
    const buildingId = await addBuilding('B-types');
    await addEntry({ labels: inBuilding(buildingId), amountCents: 500 });
    await addEntry({ labels: inBuilding(buildingId), amountCents: 200, type: 'refund' });
    await addEntry({ labels: inBuilding(buildingId), amountCents: 900, type: 'income' });
    expect((await list(`?labels=${buildingId}`)).totals).toEqual({ expense: 500, refund: 200, income: 900 });
  });

  it('filters by the expense year', async () => {
    const buildingId = await addBuilding('B-year');
    await addEntry({ labels: inBuilding(buildingId), entryDate: '2025-12-31' });
    await addEntry({ labels: inBuilding(buildingId), entryDate: '2026-01-01' });
    expect((await list(`?labels=${buildingId}&year=2026`)).count).toBe(1);
  });

  it('saving the same entry twice updates it instead of adding a copy', async () => {
    const { id } = await addEntry({ vendor: 'first-save' });
    await call('PUT', `/entries/${id}`, entry({ vendor: 'second-save' }));
    expect((await list('?q=first-save')).count).toBe(0);
    expect((await list('?q=second-save')).count).toBe(1);
  });

  it('puts an entry with no amount in the inbox', async () => {
    const { id } = await addEntry({ amountCents: null });
    expect((await list('?view=inbox')).entries.map((item) => item.id)).toContain(id);
  });

  it('moves a deleted entry to trash and restores it', async () => {
    const { id } = await addEntry({ vendor: 'trash-me' });
    await call('DELETE', `/entries/${id}`);
    expect((await list('?q=trash-me')).count).toBe(0);
    expect((await list('?q=trash-me&view=trash')).count).toBe(1);
    await call('PUT', `/entries/${id}/restore`);
    expect((await list('?q=trash-me')).count).toBe(1);
  });

  it('reports a possible duplicate with the same date and amount', async () => {
    await addEntry({ amountCents: 7777 });
    const { response } = await addEntry({ amountCents: 7777 });
    expect(await response.json()).toEqual({ possibleDuplicates: 1 });
  });

  it('treats % in a search as plain text', async () => {
    await addEntry({ description: 'got 10% off' });
    await addEntry({ description: 'got 10 nails' });
    expect((await list(`?q=${encodeURIComponent('10%')}`)).count).toBe(1);
  });

  it.each([{ amountCents: 0 }, { amountCents: 1.5 }, { entryDate: '2026-02-30' }, { labels: inBuilding(newId()) }])(
    'rejects bad input %o',
    async (changes) => {
      expect((await addEntry(changes)).response.status).toBe(400);
    },
  );
});
