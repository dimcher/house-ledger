import type { Hideable, Labels, ListItem, Lists, ListSettings } from '../shared/model';

type ListRow = Omit<ListSettings, 'isHidden' | 'allowsMany'> & { isHidden: number; allowsMany: number };
type ItemRow = Omit<ListItem, 'isHidden'> & { isHidden: number; listId: string };
type NameOwner = { isHidden: number } | null;

function toItem({ id, name, isHidden, parentId }: ItemRow): ListItem {
  return { id, name, isHidden: isHidden === 1, parentId };
}

function toSettings({ isHidden, allowsMany, ...row }: ListRow): ListSettings {
  return { ...row, isHidden: isHidden === 1, allowsMany: allowsMany === 1 };
}

export async function readLists(db: D1Database): Promise<Lists> {
  const [lists, items] = await Promise.all([
    db
      .prepare(
        `SELECT id, name, is_hidden AS isHidden, allows_many AS allowsMany, parent_list_id AS parentListId
         FROM lists ORDER BY position, name`,
      )
      .all<ListRow>(),
    db
      .prepare(
        `SELECT id, name, is_hidden AS isHidden, list_id AS listId, parent_id AS parentId
         FROM list_items ORDER BY name`,
      )
      .all<ItemRow>(),
  ]);
  return lists.results.map((list) => ({
    ...toSettings(list),
    items: items.results.filter((item) => item.listId === list.id).map(toItem),
  }));
}

function nameProblem(name: string, owner: NameOwner): string | null {
  if (!owner) return null;
  return owner.isHidden ? `"${name}" already exists, but it is hidden` : `"${name}" already exists`;
}

export async function listNameProblem(db: D1Database, list: Hideable): Promise<string | null> {
  const owner = await db
    .prepare('SELECT is_hidden AS isHidden FROM lists WHERE name = ? AND id <> ?')
    .bind(list.name, list.id)
    .first<NameOwner>();
  return nameProblem(list.name, owner);
}

export async function itemNameProblem(db: D1Database, listId: string, item: ListItem): Promise<string | null> {
  const owner = await db
    .prepare(
      `SELECT i.is_hidden AS isHidden FROM list_items i LEFT JOIN list_items self ON self.id = ?3
       WHERE i.list_id = ?1 AND i.name = ?2 AND i.id <> ?3
         AND (i.parent_id IS NULL OR COALESCE(self.parent_id, ?4) IS NULL OR i.parent_id = COALESCE(self.parent_id, ?4))`,
    )
    .bind(listId, item.name, item.id, item.parentId)
    .first<NameOwner>();
  return nameProblem(item.name, owner);
}

export async function canBeParentList(db: D1Database, listId: string): Promise<boolean> {
  return (await db.prepare('SELECT id FROM lists WHERE id = ? AND allows_many = 0').bind(listId).first()) !== null;
}

export async function saveList(db: D1Database, list: ListSettings): Promise<void> {
  await db
    .prepare(
      `INSERT INTO lists (id, name, is_hidden, allows_many, parent_list_id, position)
       VALUES (?, ?, ?, ?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM lists))
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, is_hidden = excluded.is_hidden`,
    )
    .bind(list.id, list.name, Number(list.isHidden), Number(list.allowsMany), list.parentListId)
    .run();
}

/** An item never changes its list or its parent, because saved entries already count under them. */
export async function saveListItem(db: D1Database, listId: string, item: ListItem): Promise<boolean> {
  const result = await db
    .prepare(
      `INSERT INTO list_items (id, list_id, name, is_hidden, parent_id)
       SELECT ?1, id, ?2, ?3, ?4 FROM lists
       WHERE id = ?5
         AND (?4 IS NULL OR EXISTS (SELECT 1 FROM list_items p WHERE p.id = ?4 AND p.list_id = lists.parent_list_id))
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, is_hidden = excluded.is_hidden
       WHERE list_id = excluded.list_id`,
    )
    .bind(item.id, item.name, Number(item.isHidden), item.parentId, listId)
    .run();
  return result.meta.changes > 0;
}

export async function orderLists(db: D1Database, ids: string[]): Promise<void> {
  await db
    .prepare(
      `UPDATE lists SET position = (SELECT key FROM json_each(?1) WHERE value = lists.id)
       WHERE id IN (SELECT value FROM json_each(?1))`,
    )
    .bind(JSON.stringify(ids))
    .run();
}

/** Each label must be an item of its list, and only a list that allows many can have more than one. */
export async function areValidLabels(db: D1Database, labels: Labels): Promise<boolean> {
  const wanted = Object.values(labels).flat().length;
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS count FROM json_each(?) chosen
       JOIN json_each(chosen.value) label
       JOIN list_items item ON item.id = label.value AND item.list_id = chosen.key
       JOIN lists ON lists.id = item.list_id AND (lists.allows_many = 1 OR json_array_length(chosen.value) = 1)`,
    )
    .bind(JSON.stringify(labels))
    .first<{ count: number }>();
  return row?.count === wanted;
}
