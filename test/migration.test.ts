import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { expect, it } from 'vitest';

const { OLD_DB, TEST_MIGRATIONS } = env as unknown as { OLD_DB: D1Database; TEST_MIGRATIONS: D1Migration[] };

const OLD_DATA = [
  "INSERT INTO buildings VALUES ('b1', '9459'), ('b2', 'Unused')",
  "INSERT INTO categories VALUES ('c1', 'Properties'), ('c2', '9459')",
  `INSERT INTO entries (id, type, amount_cents, entry_date, category_id, building_id, deleted_at) VALUES
     ('both', 'expense', 199, '2026-12-23', 'c1', 'b1', NULL),
     ('none', 'income', 500, '2026-12-22', NULL, NULL, NULL),
     ('trashed', 'refund', NULL, '2026-12-21', NULL, 'b1', '2026-12-23')`,
  "INSERT INTO receipts (id, entry_id, object_key, filename, content_type, size_bytes) VALUES ('r', 'both', 'k', 'f', 't', 1)",
];

async function rows(sql: string) {
  return (await OLD_DB.prepare(sql).all()).results;
}

it('moves every building and category of a filled ledger into the new lists', async () => {
  await applyD1Migrations(OLD_DB, TEST_MIGRATIONS.slice(0, 1));
  await OLD_DB.batch(OLD_DATA.map((sql) => OLD_DB.prepare(sql)));
  const readUntouched = () => Promise.all([rows('SELECT * FROM entries'), rows('SELECT * FROM receipts')]);
  const before = await readUntouched();

  await applyD1Migrations(OLD_DB, TEST_MIGRATIONS);

  expect(await readUntouched()).toEqual(before);
  expect(
    await rows(
      'SELECT l.name AS list, i.id, i.name FROM list_items i JOIN lists l ON l.id = i.list_id WHERE length(i.id) = 2 ORDER BY i.id',
    ),
  ).toEqual([
    { list: 'Building', id: 'b1', name: '9459' },
    { list: 'Building', id: 'b2', name: 'Unused' },
    { list: 'Category', id: 'c1', name: 'Properties' },
    { list: 'Category', id: 'c2', name: '9459' },
  ]);
  expect(await rows('SELECT entry_id AS entry, item_id AS item FROM entry_labels ORDER BY entry_id, item_id')).toEqual([
    { entry: 'both', item: 'b1' },
    { entry: 'both', item: 'c1' },
    { entry: 'trashed', item: 'b1' },
  ]);
});
