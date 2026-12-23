import { BUILDING_LIST_ID, CATEGORY_LIST_ID, type Labels, type Lists, type NamedItem } from '../shared/model';

const LISTS_KEY = 'custom-lists';
const LABELS_KEY = 'custom-labels';
const OLD_LISTS_KEY = 'lists';
const OLD_LABELS_KEY = 'last-labels';

type OldLists = { buildings: NamedItem[]; categories: NamedItem[] };
type OldLabels = { buildingId: string | null; categoryId: string | null };

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '') as T;
  } catch {
    return null;
  }
}

function toList(id: string, name: string, items: NamedItem[]) {
  const shared = { isHidden: false, allowsMany: false, parentListId: null };
  return { id, name, ...shared, items: items.map((item) => ({ ...item, isHidden: false, parentId: null })) };
}

function readOldLists(): Lists {
  const old = read<OldLists>(OLD_LISTS_KEY);
  if (!old) return [];
  return [toList(BUILDING_LIST_ID, 'Building', old.buildings), toList(CATEGORY_LIST_ID, 'Category', old.categories)];
}

function readOldLabels(): Labels {
  const old = read<OldLabels>(OLD_LABELS_KEY);
  if (!old) return {};
  const toLabel = (id: string | null) => (id ? [id] : []);
  return { [BUILDING_LIST_ID]: toLabel(old.buildingId), [CATEGORY_LIST_ID]: toLabel(old.categoryId) };
}

/** Tags belong to one entry, so only one-choice lists are remembered for the next one. */
function worthRepeating(labels: Labels, lists: Lists): Labels {
  const usable = lists
    .filter((list) => !list.isHidden && !list.allowsMany)
    .flatMap((list) => list.items.filter((item) => !item.isHidden));
  const usableIds = new Set(usable.map((item) => item.id));
  return Object.fromEntries(
    Object.entries(labels).filter(([, ids]) => ids?.length && ids.every((id) => usableIds.has(id))),
  );
}

export const readSavedLists = (): Lists => read<Lists>(LISTS_KEY) ?? readOldLists();
export const saveLists = (lists: Lists) => localStorage.setItem(LISTS_KEY, JSON.stringify(lists));
export const readLastLabels = (): Labels =>
  worthRepeating(read<Labels>(LABELS_KEY) ?? readOldLabels(), readSavedLists());
export const saveLastLabels = (labels: Labels) => localStorage.setItem(LABELS_KEY, JSON.stringify(labels));
