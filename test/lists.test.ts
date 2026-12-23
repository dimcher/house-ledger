import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { BUILDING_LIST_ID, CATEGORY_LIST_ID, SUBCATEGORY_LIST_ID, TAGS_LIST_ID, type Lists } from '../src/shared/model';
import type { Bindings } from '../src/worker/env';
import { addBuilding, addCategory, addEntry, addItem, addList, call, entry, inBuilding, list, newId } from './client';

const { DB } = env as unknown as Bindings;

async function readAll(): Promise<Lists> {
  return (await (await call('GET', '/lists')).json<{ lists: Lists }>()).lists;
}

async function labelsOf(id: string) {
  return (await list()).entries.find((item) => item.id === id)?.labels;
}

describe('lists', () => {
  it('starts with a subcategory under each category, and tags that allow several', async () => {
    const start = (await readAll()).slice(0, 5);
    expect(start.map((item) => item.name)).toEqual(['Category', 'Subcategory', 'Building', 'Cost type', 'Tags']);
    expect(start[1]?.parentListId).toBe(CATEGORY_LIST_ID);
    expect(start.filter((item) => item.allowsMany).map((item) => item.id)).toEqual([TAGS_LIST_ID]);
  });

  it('adds a list at the end, renames it and moves it up', async () => {
    const id = await addList('Person');
    expect((await readAll()).at(-1)).toEqual({
      id,
      name: 'Person',
      isHidden: false,
      allowsMany: false,
      parentListId: null,
      items: [],
    });
    await call('PUT', `/lists/${id}`, { name: 'Who paid' });
    const others = (await readAll()).map((item) => item.id).filter((item) => item !== id);
    expect((await call('PUT', '/list-order', { ids: [id, ...others] })).status).toBe(204);
    expect((await readAll()).map((item) => item.id)).toEqual([id, ...others]);
    expect((await readAll())[0]?.name).toBe('Who paid');
    await call('PUT', '/list-order', { ids: [...others, id] });
  });

  it('allows the same name in two lists but not twice in one', async () => {
    const [first, second] = [await addList('L-one'), await addList('L-two')];
    await addItem(first, 'Garage');
    expect((await call('PUT', `/lists/${second}/items/${newId()}`, { name: 'Garage' })).status).toBe(200);
    expect((await call('PUT', `/lists/${first}/items/${newId()}`, { name: 'garage' })).status).toBe(409);
  });

  it('says when the taken name is hidden', async () => {
    const id = await addBuilding('Sold house');
    await call('PUT', `/lists/${BUILDING_LIST_ID}/items/${id}`, { name: 'Sold house', isHidden: true });
    const response = await call('PUT', `/lists/${BUILDING_LIST_ID}/items/${newId()}`, { name: 'Sold house' });
    expect(await response.json()).toEqual({ error: '"Sold house" already exists, but it is hidden' });
  });

  it.each(['Date', 'amount', ' Year ', 'Building', ''])('rejects "%s" as a list name', async (name) => {
    expect((await call('PUT', `/lists/${newId()}`, { name })).status).toBeGreaterThanOrEqual(400);
  });

  it('rejects an item for a list that does not exist, and moving an item to another list', async () => {
    expect((await call('PUT', `/lists/${newId()}/items/${newId()}`, { name: 'Lost' })).status).toBe(404);
    const id = await addBuilding('Stays here');
    expect((await call('PUT', `/lists/${CATEGORY_LIST_ID}/items/${id}`, { name: 'Moved' })).status).toBe(404);
  });
});

describe('subcategories', () => {
  const addSub = (name: string, parentId: string | null) =>
    call('PUT', `/lists/${SUBCATEGORY_LIST_ID}/items/${newId()}`, { name, parentId });

  it('allows the same name under two categories, but not twice where both would be offered', async () => {
    const [home, property] = [await addCategory('S-home'), await addCategory('S-property')];
    expect((await addSub('S-repairs', home)).status).toBe(200);
    expect((await addSub('S-repairs', property)).status).toBe(200);
    expect((await addSub('s-REPAIRS', home)).status).toBe(409);
    expect((await addSub('S-repairs', null)).status).toBe(409);
  });

  it('keeps its category when it is renamed', async () => {
    const home = await addCategory('S-keeps');
    const id = await addItem(SUBCATEGORY_LIST_ID, 'S-old', home);
    await call('PUT', `/lists/${SUBCATEGORY_LIST_ID}/items/${id}`, { name: 'S-new', parentId: null });
    const items = (await readAll()).find((item) => item.id === SUBCATEGORY_LIST_ID)?.items;
    expect(items?.find((item) => item.id === id)).toMatchObject({ name: 'S-new', parentId: home });
  });

  it('refuses a parent from another list, and a list under a list with several choices', async () => {
    expect((await addSub('S-wrong', await addBuilding('S-building'))).status).toBe(404);
    const under = (parentListId: string) => call('PUT', `/lists/${newId()}`, { name: `S-${newId()}`, parentListId });
    expect((await under(TAGS_LIST_ID)).status).toBe(400);
    expect((await under(newId())).status).toBe(400);
    expect((await under(BUILDING_LIST_ID)).status).toBe(200);
  });
});

describe('labels', () => {
  it('counts an entry once, however many lists it is in', async () => {
    const [person, project] = [await addList('T-person'), await addList('T-project')];
    const [me, roof] = [await addItem(person, 'Me'), await addItem(project, 'Roof')];
    const building = await addBuilding('T-building');
    await addEntry({ amountCents: 700, labels: { ...inBuilding(building), [person]: [me], [project]: [roof] } });
    await addEntry({ amountCents: 50, labels: { ...inBuilding(building), [person]: [me] } });
    const page = await list(`?labels=${building},${me}`);
    expect([page.count, page.totals.expense]).toEqual([2, 750]);
    expect((await list(`?labels=${me},${roof}`)).totals.expense).toBe(700);
  });

  it('changes only the lists that are sent, and clears one that is sent empty', async () => {
    const other = await addList('T-untouched');
    const [item, building] = [await addItem(other, 'Kept'), await addBuilding('T-cleared')];
    const { id } = await addEntry({ labels: { ...inBuilding(building), [other]: [item] } });
    await call('PUT', `/entries/${id}`, entry({ labels: inBuilding(null) }));
    expect(await labelsOf(id)).toEqual({ [other]: [item] });
  });

  it('keeps the label when its name is hidden', async () => {
    const building = await addBuilding('T-hidden');
    const { id } = await addEntry({ labels: inBuilding(building) });
    await call('PUT', `/lists/${BUILDING_LIST_ID}/items/${building}`, { name: 'T-hidden', isHidden: true });
    expect((await call('PUT', `/entries/${id}`, entry({ labels: inBuilding(building) }))).status).toBe(200);
    expect(await labelsOf(id)).toEqual(inBuilding(building));
  });

  it('rejects a name that belongs to another list', async () => {
    const building = await addBuilding('T-wrong-list');
    const { id, response } = await addEntry({ labels: { [CATEGORY_LIST_ID]: [building] } });
    expect(response.status).toBe(400);
    expect(await labelsOf(id)).toBeUndefined();
  });

  it('keeps several tags, but takes one name from a normal list', async () => {
    const tags = [await addItem(TAGS_LIST_ID, 'T-tax'), await addItem(TAGS_LIST_ID, 'T-kitchen')];
    const { id } = await addEntry({ amountCents: 300, labels: { [TAGS_LIST_ID]: tags } });
    expect((await labelsOf(id))?.[TAGS_LIST_ID]?.toSorted()).toEqual(tags.toSorted());
    expect((await list(`?labels=${tags.join(',')}`)).totals.expense).toBe(300);
    const both = [await addBuilding('T-first'), await addBuilding('T-second')];
    expect((await addEntry({ labels: { [BUILDING_LIST_ID]: both } })).response.status).toBe(400);
  });

  it('has a database that refuses a name from a wrong list', async () => {
    const building = await addBuilding('T-db');
    const { id } = await addEntry({ labels: inBuilding(building) });
    const insert = DB.prepare('INSERT INTO entry_labels VALUES (?, ?, ?)').bind(id, CATEGORY_LIST_ID, building);
    await expect(insert.run()).rejects.toThrow(/FOREIGN KEY/);
  });
});
