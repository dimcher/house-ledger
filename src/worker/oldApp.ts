import {
  BUILDING_LIST_ID,
  CATEGORY_LIST_ID,
  entryFilterSchema,
  entryInputSchema,
  type Entry,
  type EntryFilter,
  type EntryInput,
  type ListItem,
  type Lists,
} from '../shared/model';

/**
 * A phone keeps the old app until its owner taps Update, and entries saved there with no signal wait in the old format.
 * Everything here lets them keep working. It can go once no device runs the old app.
 */
export const OLD_LIST_IDS = { buildings: BUILDING_LIST_ID, categories: CATEGORY_LIST_ID };

type OldEntryFields = { buildingId: string | null; categoryId: string | null };
type OldLists = { buildings: ListItem[]; categories: ListItem[] };

const toLabel = (id: string | null | undefined) => (id === null ? [] : [id]);

function withLabels(body: object): object {
  if ('labels' in body) return body;
  const old = body as Partial<OldEntryFields>;
  return {
    ...body,
    labels: { [BUILDING_LIST_ID]: toLabel(old.buildingId), [CATEGORY_LIST_ID]: toLabel(old.categoryId) },
  };
}

export function parseEntry(body: unknown): EntryInput {
  return entryInputSchema.parse(typeof body === 'object' && body !== null ? withLabels(body) : body);
}

export function parseFilter({ building, category, labels, ...query }: Record<string, string | undefined>): EntryFilter {
  return entryFilterSchema.parse({ ...query, labels: [labels, building, category].filter(Boolean).join(',') });
}

export function withOldFields(entry: Entry): Entry & OldEntryFields {
  return {
    ...entry,
    buildingId: entry.labels[BUILDING_LIST_ID]?.[0] ?? null,
    categoryId: entry.labels[CATEGORY_LIST_ID]?.[0] ?? null,
  };
}

export function toOldLists(lists: Lists): OldLists {
  const itemsOf = (id: string) => lists.find((list) => list.id === id)?.items ?? [];
  return { buildings: itemsOf(BUILDING_LIST_ID), categories: itemsOf(CATEGORY_LIST_ID) };
}
