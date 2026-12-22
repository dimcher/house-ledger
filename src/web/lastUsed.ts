import type { Lists } from '../shared/model';

const LISTS_KEY = 'lists';
const LABELS_KEY = 'last-labels';

export type LastLabels = { buildingId: string | null; categoryId: string | null };

function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '') as T;
  } catch {
    return fallback;
  }
}

export const readSavedLists = () => read<Lists>(LISTS_KEY, { buildings: [], categories: [] });
export const saveLists = (lists: Lists) => localStorage.setItem(LISTS_KEY, JSON.stringify(lists));
export const readLastLabels = () => read<LastLabels>(LABELS_KEY, { buildingId: null, categoryId: null });
export const saveLastLabels = (labels: LastLabels) => localStorage.setItem(LABELS_KEY, JSON.stringify(labels));
