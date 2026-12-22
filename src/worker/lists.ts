import type { Lists, NamedItem } from '../shared/model';

export type ListTable = 'buildings' | 'categories';

async function readList(db: D1Database, table: ListTable): Promise<NamedItem[]> {
  const { results } = await db.prepare(`SELECT id, name FROM ${table} ORDER BY name`).all<NamedItem>();
  return results;
}

export async function readLists(db: D1Database): Promise<Lists> {
  const [buildings, categories] = await Promise.all([readList(db, 'buildings'), readList(db, 'categories')]);
  return { buildings, categories };
}

export async function isNameTaken(db: D1Database, table: ListTable, item: NamedItem): Promise<boolean> {
  const row = await db.prepare(`SELECT id FROM ${table} WHERE name = ? AND id <> ?`).bind(item.name, item.id).first();
  return row !== null;
}

export async function saveListItem(db: D1Database, table: ListTable, item: NamedItem): Promise<void> {
  await db
    .prepare(`INSERT INTO ${table} (id, name) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name`)
    .bind(item.id, item.name)
    .run();
}

export async function listItemExists(db: D1Database, table: ListTable, id: string | null): Promise<boolean> {
  if (id === null) return true;
  return (await db.prepare(`SELECT id FROM ${table} WHERE id = ?`).bind(id).first()) !== null;
}
