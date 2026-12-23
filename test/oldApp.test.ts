import { afterEach, describe, expect, it, vi } from 'vitest';
import { BUILDING_LIST_ID, CATEGORY_LIST_ID, type Entry, type ListItem } from '../src/shared/model';
import { readLastLabels, readSavedLists } from '../src/web/lastUsed';
import { addBuilding, addEntry, addItem, addList, call, inBuilding, inCategory, newId } from './client';

const oldEntry = {
  type: 'expense',
  amountCents: 1000,
  entryDate: '2026-05-01',
  vendor: '',
  description: '',
  categoryId: null,
};

async function find(buildingId: string) {
  const page = await call('GET', `/entries?building=${buildingId}`);
  return (await page.json<{ entries: (Entry & { buildingId: string | null })[] }>()).entries;
}

describe('a device that still runs the old app', () => {
  it('adds a building, saves an entry with it, and finds it again', async () => {
    const buildingId = newId();
    expect((await call('PUT', `/buildings/${buildingId}`, { name: 'Old app' })).status).toBe(200);
    expect((await call('PUT', `/entries/${newId()}`, { ...oldEntry, buildingId })).status).toBe(200);
    expect(await find(buildingId)).toMatchObject([{ buildingId, categoryId: null, labels: inBuilding(buildingId) }]);
  });

  it('gets its two lists in the shape it knows', async () => {
    const id = await addBuilding('Old shape');
    const body = await (await call('GET', '/lists')).json<{ buildings: ListItem[]; categories: ListItem[] }>();
    expect(body.buildings).toContainEqual(expect.objectContaining({ id, name: 'Old shape', isHidden: false }));
    expect(Array.isArray(body.categories)).toBe(true);
  });

  it('does not wipe the labels it does not know about', async () => {
    const [person, building] = [await addList('O-person'), await addBuilding('O-building')];
    const me = await addItem(person, 'Me');
    const { id } = await addEntry({ labels: { [person]: [me] } });
    await call('PUT', `/entries/${id}`, { ...oldEntry, buildingId: building });
    expect((await find(building))[0]?.labels).toEqual({ ...inBuilding(building), [person]: [me] });
  });
});

describe('the first start after the update', () => {
  const store = (values: Record<string, unknown>) =>
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => (key in values ? JSON.stringify(values[key]) : null),
    });
  afterEach(() => vi.unstubAllGlobals());

  it('reads the lists and last choices the old app saved', () => {
    store({
      lists: { buildings: [{ id: 'b', name: '9459' }], categories: [{ id: 'c', name: 'Home' }] },
      'last-labels': { buildingId: 'b', categoryId: 'c' },
    });
    expect(readSavedLists().map((list) => [list.id, list.items[0]?.name])).toEqual([
      [BUILDING_LIST_ID, '9459'],
      [CATEGORY_LIST_ID, 'Home'],
    ]);
    expect(readLastLabels()).toEqual({ ...inBuilding('b'), ...inCategory('c') });
  });

  it('starts empty on a new device', () => {
    store({});
    expect([readSavedLists(), readLastLabels()]).toEqual([[], {}]);
  });

  it('does not offer a hidden name again as the last choice', () => {
    const items = [{ id: 'b', name: '9459', isHidden: true }];
    store({
      'custom-lists': [{ id: BUILDING_LIST_ID, name: 'Building', isHidden: false, items }],
      'custom-labels': inBuilding('b'),
    });
    expect(readLastLabels()).toEqual({});
  });
});
