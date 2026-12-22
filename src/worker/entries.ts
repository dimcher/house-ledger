import {
  LIST_LIMIT,
  type Entry,
  type EntryFilter,
  type EntryInput,
  type EntryPage,
  type EntryType,
  type EntryView,
  type Receipt,
  type Totals,
} from '../shared/model';

type EntryRow = Omit<Entry, 'receipts'> & { receiptsJson: string };
type TotalRow = { type: EntryType; cents: number; count: number };
type Where = { sql: string; params: string[] };

const ENTRY_COLUMNS = `
  e.id, e.type, e.amount_cents AS amountCents, e.entry_date AS entryDate, e.vendor, e.description,
  e.category_id AS categoryId, e.building_id AS buildingId,
  (SELECT json_group_array(json_object('id', r.id, 'filename', r.filename, 'contentType', r.content_type))
     FROM receipts r WHERE r.entry_id = e.id AND r.deleted_at IS NULL) AS receiptsJson`;

const VIEW_CONDITIONS: Record<EntryView, string> = {
  active: 'e.deleted_at IS NULL',
  inbox: 'e.deleted_at IS NULL AND e.amount_cents IS NULL',
  trash: 'e.deleted_at IS NOT NULL',
};

function likePattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, '\\$&')}%`;
}

function searchCondition(text: string): Where {
  const pattern = likePattern(text);
  return {
    sql: "(e.vendor LIKE ? ESCAPE '\\' OR e.description LIKE ? ESCAPE '\\')",
    params: [pattern, pattern],
  };
}

function buildWhere(filter: EntryFilter): Where {
  const parts: Where[] = [{ sql: VIEW_CONDITIONS[filter.view], params: [] }];
  if (filter.building) parts.push({ sql: 'e.building_id = ?', params: [filter.building] });
  if (filter.category) parts.push({ sql: 'e.category_id = ?', params: [filter.category] });
  if (filter.year) parts.push({ sql: 'e.entry_date LIKE ?', params: [`${filter.year}-%`] });
  if (filter.q) parts.push(searchCondition(filter.q));
  return { sql: parts.map((part) => part.sql).join(' AND '), params: parts.flatMap((part) => part.params) };
}

function toEntry({ receiptsJson, ...entry }: EntryRow): Entry {
  return { ...entry, receipts: JSON.parse(receiptsJson) as Receipt[] };
}

function toTotals(rows: TotalRow[]): Totals {
  const centsFor = (type: EntryType) => rows.find((row) => row.type === type)?.cents ?? 0;
  return { expense: centsFor('expense'), income: centsFor('income'), refund: centsFor('refund') };
}

export async function findEntries(db: D1Database, filter: EntryFilter): Promise<EntryPage> {
  const where = buildWhere(filter);
  const entries = db
    .prepare(
      `SELECT ${ENTRY_COLUMNS} FROM entries e WHERE ${where.sql}
       ORDER BY e.entry_date DESC, e.created_at DESC LIMIT ${LIST_LIMIT}`,
    )
    .bind(...where.params)
    .all<EntryRow>();
  const totals = db
    .prepare(
      `SELECT e.type, COALESCE(SUM(e.amount_cents), 0) AS cents, COUNT(*) AS count
       FROM entries e WHERE ${where.sql} GROUP BY e.type`,
    )
    .bind(...where.params)
    .all<TotalRow>();
  const [entryRows, totalRows] = await Promise.all([entries, totals]);
  return {
    entries: entryRows.results.map(toEntry),
    totals: toTotals(totalRows.results),
    count: totalRows.results.reduce((sum, row) => sum + row.count, 0),
  };
}

export async function findAllEntries(db: D1Database, filter: EntryFilter): Promise<Entry[]> {
  const where = buildWhere(filter);
  const { results } = await db
    .prepare(`SELECT ${ENTRY_COLUMNS} FROM entries e WHERE ${where.sql} ORDER BY e.entry_date, e.created_at`)
    .bind(...where.params)
    .all<EntryRow>();
  return results.map(toEntry);
}

export async function saveEntry(db: D1Database, id: string, input: EntryInput): Promise<void> {
  await db
    .prepare(
      `INSERT INTO entries (id, type, amount_cents, entry_date, vendor, description, category_id, building_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         type = excluded.type, amount_cents = excluded.amount_cents, entry_date = excluded.entry_date,
         vendor = excluded.vendor, description = excluded.description, category_id = excluded.category_id,
         building_id = excluded.building_id, updated_at = CURRENT_TIMESTAMP`,
    )
    .bind(
      id,
      input.type,
      input.amountCents,
      input.entryDate,
      input.vendor,
      input.description,
      input.categoryId,
      input.buildingId,
    )
    .run();
}

export async function countPossibleDuplicates(db: D1Database, id: string, input: EntryInput): Promise<number> {
  if (input.amountCents === null) return 0;
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS count FROM entries
       WHERE id <> ? AND type = ? AND amount_cents = ? AND entry_date = ? AND deleted_at IS NULL`,
    )
    .bind(id, input.type, input.amountCents, input.entryDate)
    .first<{ count: number }>();
  return row?.count ?? 0;
}

export async function setEntryDeleted(db: D1Database, id: string, isDeleted: boolean): Promise<boolean> {
  const deletedAt = isDeleted ? 'CURRENT_TIMESTAMP' : 'NULL';
  const result = await db.prepare(`UPDATE entries SET deleted_at = ${deletedAt} WHERE id = ?`).bind(id).run();
  return result.meta.changes > 0;
}

export async function entryExists(db: D1Database, id: string): Promise<boolean> {
  return (await db.prepare('SELECT id FROM entries WHERE id = ?').bind(id).first()) !== null;
}
