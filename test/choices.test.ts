import { describe, expect, it } from 'vitest';
import { choose, itemPath, offeredItems, withItem } from '../src/shared/choices';
import type { List, ListItem } from '../src/shared/model';

const item = (id: string, parentId: string | null = null): ListItem => ({ id, name: id, isHidden: false, parentId });
const makeList = (id: string, items: ListItem[], parentListId: string | null = null): List => ({
  id,
  name: id,
  isHidden: false,
  allowsMany: false,
  parentListId,
  items,
});

const category = makeList('category', [item('home'), item('property')]);
const sub = makeList('sub', [item('garden', 'home'), item('roof', 'property'), item('other')], 'category');
const detail = makeList('detail', [item('tiles', 'roof')], 'sub');
const lists = [category, sub, detail];
const offeredIds = (labels: Record<string, string[]>, from = lists) =>
  offeredItems(from, labels, sub).map(({ id }) => id);

describe('choices', () => {
  it('offers only the subcategories of the chosen category, and all of them before one is chosen', () => {
    expect(offeredIds({ category: ['home'] })).toEqual(['garden', 'other']);
    expect(offeredIds({})).toEqual(['garden', 'roof', 'other']);
  });

  it('stops offering subcategories of a hidden category, but keeps one that is already chosen', () => {
    const hidden = makeList('category', [{ ...item('home'), isHidden: true }, item('property')]);
    expect(offeredIds({}, [hidden, sub])).toEqual(['roof', 'other']);
    expect(offeredIds({ sub: ['garden'] }, [hidden, sub])).toEqual(['garden', 'roof', 'other']);
  });

  it('offers every subcategory when the whole category list is hidden', () => {
    expect(offeredIds({ category: ['home'] }, [{ ...category, isHidden: true }, sub])).toEqual([
      'garden',
      'roof',
      'other',
    ]);
  });

  it('chooses every level above the picked name', () => {
    expect(choose(lists, {}, detail, ['tiles'])).toEqual({ category: ['property'], sub: ['roof'], detail: ['tiles'] });
  });

  it('clears what no longer fits when the category changes, and keeps what does', () => {
    const labels = { category: ['property'], sub: ['roof'], detail: ['tiles'], building: ['9459'] };
    expect(choose(lists, labels, category, ['home'])).toEqual({
      category: ['home'],
      sub: [],
      detail: [],
      building: ['9459'],
    });
    expect(choose(lists, { category: ['home'], sub: ['other'] }, category, ['property']).sub).toEqual(['other']);
  });

  it('can choose a name that was added a moment ago', () => {
    const added = withItem(lists, 'sub', item('pool', 'home'));
    expect(choose(added, {}, sub, ['pool'])).toMatchObject({ sub: ['pool'] });
  });

  it('names a subcategory with its category', () => {
    expect(itemPath(lists, sub, item('garden', 'home'))).toBe('home › garden');
    expect(itemPath(lists, sub, item('other'))).toBe('other');
  });
});
