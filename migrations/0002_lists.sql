CREATE TABLE lists (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  position INTEGER NOT NULL,
  allows_many INTEGER NOT NULL DEFAULT 0 CHECK (allows_many IN (0, 1)),
  parent_list_id TEXT REFERENCES lists(id),
  is_hidden INTEGER NOT NULL DEFAULT 0 CHECK (is_hidden IN (0, 1))
);

CREATE TABLE list_items (
  id TEXT PRIMARY KEY,
  list_id TEXT NOT NULL REFERENCES lists(id),
  name TEXT NOT NULL COLLATE NOCASE,
  parent_id TEXT REFERENCES list_items(id),
  is_hidden INTEGER NOT NULL DEFAULT 0 CHECK (is_hidden IN (0, 1)),
  UNIQUE (id, list_id)
);

CREATE TABLE entry_labels (
  entry_id TEXT NOT NULL REFERENCES entries(id),
  list_id TEXT NOT NULL REFERENCES lists(id),
  item_id TEXT NOT NULL,
  PRIMARY KEY (entry_id, list_id, item_id),
  FOREIGN KEY (item_id, list_id) REFERENCES list_items(id, list_id)
);

CREATE UNIQUE INDEX list_items_by_name ON list_items(list_id, COALESCE(parent_id, ''), name);

CREATE INDEX entry_labels_by_item ON entry_labels(item_id, entry_id);

INSERT INTO lists (id, name, position, allows_many, parent_list_id) VALUES
  ('00000000-0000-4000-8000-000000000002', 'Category', 0, 0, NULL),
  ('00000000-0000-4000-8000-000000000003', 'Subcategory', 1, 0, '00000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-000000000001', 'Building', 2, 0, NULL),
  ('00000000-0000-4000-8000-000000000004', 'Cost type', 3, 0, NULL),
  ('00000000-0000-4000-8000-000000000005', 'Tags', 4, 1, NULL);

INSERT INTO list_items (id, list_id, name) VALUES
  ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000004', 'Repairs'),
  ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000004', 'Utilities'),
  ('00000000-0000-4000-8000-000000000103', '00000000-0000-4000-8000-000000000004', 'Insurance'),
  ('00000000-0000-4000-8000-000000000104', '00000000-0000-4000-8000-000000000004', 'Tax');

INSERT INTO list_items (id, list_id, name)
SELECT id, '00000000-0000-4000-8000-000000000001', name FROM buildings;

INSERT INTO list_items (id, list_id, name)
SELECT id, '00000000-0000-4000-8000-000000000002', name FROM categories;

INSERT INTO entry_labels (entry_id, list_id, item_id)
SELECT id, '00000000-0000-4000-8000-000000000001', building_id FROM entries WHERE building_id IS NOT NULL;

INSERT INTO entry_labels (entry_id, list_id, item_id)
SELECT id, '00000000-0000-4000-8000-000000000002', category_id FROM entries WHERE category_id IS NOT NULL;
