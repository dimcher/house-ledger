#!/usr/bin/env bash
# Proves ledger-backup.sh on made-up local data: a full round trip, then each way it must refuse.
#
# Usage: test-ledger-backup.sh

set -euo pipefail

export WRANGLER_HIDE_BANNER=true WRANGLER_SEND_METRICS=false

project="$(cd "$(dirname "$0")/.." && pwd)"
backup="$project/scripts/ledger-backup.sh"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
source_place=(--local --persist-to "$work/source")
target_place=(--local --persist-to "$work/target")
photo=receipts/e1/r1
document=receipts/e2/r2
building_list=00000000-0000-4000-8000-000000000001
category_list=00000000-0000-4000-8000-000000000002
subcategory_list=00000000-0000-4000-8000-000000000003

wrangler() {
    "$project/node_modules/.bin/wrangler" --cwd "$project" "$@" </dev/null >"$work/wrangler.log" 2>&1 ||
        { cat "$work/wrangler.log" >&2; return 1; }
}

fail() {
    echo "FAILED: $1" >&2
    exit 1
}

make_receipts() {
    printf '\x00\x01\xffbinary\r\nphoto\n' >"$work/photo"
    head -c 300000 /dev/urandom >"$work/document"
}

size_of() {
    wc -c <"$1" | tr -d ' '
}

make_ledger() {
    wrangler d1 migrations apply DB "${source_place[@]}"
    cat >"$work/seed.sql" <<SQL
INSERT INTO list_items (id, list_id, name) VALUES ('s1','$subcategory_list','Pipes');
INSERT INTO list_items (id, list_id, name) VALUES
    ('b1','$building_list','9459'),('b2','$building_list','O''Neil; "Main" St'),('c1','$category_list','Repairs');
UPDATE list_items SET parent_id = 'c1' WHERE id = 's1';
INSERT INTO entries (id, type, amount_cents, entry_date, vendor, description)
VALUES ('e1','expense',199,'2026-12-23','Joe''s; DROP TABLE x;','line one
line two 🧾 \\n -- not a comment');
INSERT INTO entry_labels VALUES ('e1','$building_list','b1'),('e1','$category_list','c1'),('e1','$subcategory_list','s1');
INSERT INTO entries (id, type, entry_date, deleted_at) VALUES ('e2','refund','2026-12-22','2026-12-23');
INSERT INTO receipts (id, entry_id, object_key, filename, content_type, size_bytes)
VALUES ('r1','e1','$photo','a b.jpg','image/jpeg',$(size_of "$work/photo")),
       ('r2','e2','$document','x.pdf','application/pdf',$(size_of "$work/document"));
SQL
    wrangler d1 execute DB "${source_place[@]}" --yes --file "$work/seed.sql"
    wrangler kv key put "$photo" --path "$work/photo" --binding RECEIPTS "${source_place[@]}"
    wrangler kv key put "$document" --path "$work/document" --binding RECEIPTS "${source_place[@]}"
}

same_as_the_ledger() {
    grep -qF "Joe''s; DROP TABLE x;" "$1/data.sql" &&
        grep -qF 'line two 🧾 \n -- not a comment' "$1/data.sql" &&
        cmp "$work/photo" "$1/$photo" &&
        cmp "$work/document" "$1/$document"
}

refuses() {
    local name="$1" message="$2"
    shift 2
    if "$backup" "$@" >"$work/output" 2>&1; then
        fail "$name: it did not stop"
    fi
    grep -qF "$message" "$work/output" || { cat "$work/output" >&2; fail "$name: wrong message"; }
    echo "ok: $name"
}

round_trip() {
    "$backup" save "$work/copy" "${source_place[@]}"
    same_as_the_ledger "$work/copy" || fail 'the copy is not the same as the ledger'
    "$backup" restore "$work/copy" "${target_place[@]}"
    "$backup" save "$work/second" "${target_place[@]}"
    diff -r "$work/copy" "$work/second" || fail 'the restored ledger is not the same as the copy'
    echo 'ok: save, check and restore give back the same data and receipts'
}

make_first_version_ledger() {
    cat "$project/migrations/0001_init.sql" - >"$work/first.sql" <<SQL
CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL);
INSERT INTO d1_migrations (name) VALUES ('0001_init.sql');
INSERT INTO buildings VALUES ('b1','9459');
INSERT INTO entries (id, type, amount_cents, entry_date, building_id) VALUES ('e1','expense',199,'2026-12-23','b1');
SQL
    wrangler d1 execute DB "$@" --yes --file "$work/first.sql"
}

backup_from_before_lists_still_works() {
    local old=(--local --persist-to "$work/old") new=(--local --persist-to "$work/new")
    make_first_version_ledger "${old[@]}"
    "$backup" save "$work/old-copy" "${old[@]}"
    "$backup" restore "$work/old-copy" "${new[@]}"
    wrangler d1 migrations apply DB "${new[@]}"
    wrangler d1 execute DB "${new[@]}" --json --command 'SELECT entry_id, item_id FROM entry_labels'
    grep -q '"entry_id": "e1"' "$work/wrangler.log" && grep -q '"item_id": "b1"' "$work/wrangler.log" ||
        fail 'a backup from before lists lost its building'
    echo 'ok: a backup from before lists restores and updates'
}

broken_copy() {
    rm -rf "$work/broken"
    cp -R "$work/copy" "$work/broken"
}

lost_receipt_stays_in_the_copy() {
    wrangler kv key delete "$photo" --binding RECEIPTS "${source_place[@]}"
    "$backup" save "$work/copy" "${source_place[@]}"
    same_as_the_ledger "$work/copy" || fail 'a receipt lost online was removed from the copy'
    echo 'ok: a receipt lost online stays in the copy'
}

lost_receipt_is_reported() {
    "$backup" save "$work/late" "${source_place[@]}" 2>"$work/output" || fail 'one lost receipt stopped the backup'
    grep -qF "Could not copy $photo" "$work/output" || fail 'the lost receipt was not named'
    cmp "$work/document" "$work/late/$document" || fail 'the other receipt was not copied'
    refuses 'a receipt that was never copied' "$photo" check "$work/late"
}

make_receipts
make_ledger
round_trip
backup_from_before_lists_still_works
refuses 'a database that already has data' 'The database is not empty' restore "$work/copy" "${source_place[@]}"

broken_copy
rm "$work/broken/$photo"
refuses 'a missing receipt' "$photo" check "$work/broken"

broken_copy
printf 'cut' >"$work/broken/$document"
refuses 'a receipt that was cut short' "$document" check "$work/broken"

broken_copy
echo "UPDATE entries SET amount_cents = 1 WHERE id = 'e1';" >>"$work/broken/data.sql"
refuses 'data that does not restore the same' 'not the same as the backup' check "$work/broken"

lost_receipt_stays_in_the_copy
lost_receipt_is_reported
refuses 'an unknown command' 'Usage:' remove "$work/copy"
refuses 'a missing folder' 'Usage:' check
