import type { Labels, List, ListItem, Lists } from './model';

function parentListOf(lists: Lists, list: List): List | undefined {
  return lists.find((other) => other.id === list.parentListId && !other.isHidden);
}

function parentItemOf(lists: Lists, list: List, item: ListItem): ListItem | undefined {
  return parentListOf(lists, list)?.items.find((other) => other.id === item.parentId);
}

export function itemPath(lists: Lists, list: List, item: ListItem): string {
  const parent = parentItemOf(lists, list, item);
  return parent ? `${parent.name} › ${item.name}` : item.name;
}

export function chosenParentId(lists: Lists, labels: Labels, list: List): string | null {
  const parentList = parentListOf(lists, list);
  return (parentList && labels[parentList.id]?.[0]) ?? null;
}

function isOffered(lists: Lists, labels: Labels, list: List, item: ListItem): boolean {
  if (item.isHidden) return false;
  if (!item.parentId || !parentListOf(lists, list)) return true;
  const chosen = chosenParentId(lists, labels, list);
  return chosen ? chosen === item.parentId : parentItemOf(lists, list, item)?.isHidden === false;
}

/** What is already chosen is always offered, so opening an old entry never loses a hidden name. */
export function offeredItems(lists: Lists, labels: Labels, list: List): ListItem[] {
  return list.items.filter((item) => labels[list.id]?.includes(item.id) || isOffered(lists, labels, list, item));
}

function withParentChosen(lists: Lists, labels: Labels, list: List): Labels {
  const parentList = parentListOf(lists, list);
  const parentId = list.items.find((item) => item.id === labels[list.id]?.[0])?.parentId;
  if (!parentList || !parentId) return labels;
  return withParentChosen(lists, { ...labels, [parentList.id]: [parentId] }, parentList);
}

function withoutOtherParents(lists: Lists, labels: Labels, list: List): Labels {
  const children = lists.filter((child) => child.parentListId === list.id && labels[child.id]?.length);
  return children.reduce((current, child) => {
    const fits = (item: ListItem) => !item.parentId || current[list.id]?.includes(item.parentId);
    const ids = child.items.filter((item) => current[child.id]?.includes(item.id) && fits(item)).map((item) => item.id);
    return withoutOtherParents(lists, { ...current, [child.id]: ids }, child);
  }, labels);
}

/** Choosing "Home › Repairs" also chooses Home, and moving away from Home clears it again. */
export function choose(lists: Lists, labels: Labels, list: List, ids: string[]): Labels {
  return withoutOtherParents(lists, withParentChosen(lists, { ...labels, [list.id]: ids }, list), list);
}

export function withItem(lists: Lists, listId: string, item: ListItem): Lists {
  return lists.map((list) => (list.id === listId ? { ...list, items: [...list.items, item] } : list));
}
