#!/usr/bin/env bash
# Copies the ledger out of Cloudflare, proves the copy can be restored, and restores it.
# The place is any set of Wrangler flags: --remote, or --local --persist-to <folder>.
#
# Usage: ledger-backup.sh save <folder> <place>      Copy all data, and the receipts not copied yet
#        ledger-backup.sh check <folder>             Restore the data into an empty local database,
#                                                    compare it, and look for every receipt
#        ledger-backup.sh restore <folder> <place>   Fill an empty database and its receipts

set -euo pipefail

export WRANGLER_HIDE_BANNER=true WRANGLER_SEND_METRICS=false

project="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

wrangler() {
    "$project/node_modules/.bin/wrangler" --cwd "$project" "$@" </dev/null
}

query() {
    local sql="$1"
    shift
    wrangler d1 execute DB "$@" --json --command "$sql"
}

schema() {
    query "SELECT type, name, sql FROM sqlite_master
           WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'
           ORDER BY rowid" "$@" | jq '.[0].results'
}

select_every_table() {
    jq -r '[.[] | select(.type == "table") | "SELECT * FROM \"\(.name)\" ORDER BY rowid"] | join("; ")' "$1"
}

as_sql() {
    jq -r --slurpfile schema "$1" '
        def literal:
            if . == null then "NULL"
            elif type == "string" then "\u0027" + gsub("\u0027"; "\u0027\u0027") + "\u0027"
            else tostring end;
        ($schema[0] | map(select(.type == "table") | .name)) as $tables
        | if length != ($tables | length) then error("a table is missing from the answer") else . end
        | "PRAGMA defer_foreign_keys = true;",
          ($schema[0][] | .sql + ";"),
          (to_entries[] | $tables[.key] as $table | .value.results[]
            | "INSERT INTO \"\($table)\" (\(keys_unsorted | map("\"\(.)\"") | join(", "))) VALUES (\(map(literal) | join(", ")));")
    ' "$2"
}

dump() {
    local file="$1"
    shift
    schema "$@" >"$work/schema.json"
    query "$(select_every_table "$work/schema.json")" "$@" >"$work/rows.json"
    as_sql "$work/schema.json" "$work/rows.json" >"$file"
}

receipt_list() {
    sqlite3 -separator $'\t' "$1" 'SELECT object_key, size_bytes FROM receipts ORDER BY rowid'
}

load_into_file() {
    rm -f "$work/ledger.db"
    sqlite3 -bail "$work/ledger.db" <"$1"
}

has_size() {
    [ -f "$1" ] && [ "$(wc -c <"$1")" -eq "$2" ]
}

download() {
    local key="$1" size="$2" target="$3"
    shift 3
    wrangler kv key get "$key" --binding RECEIPTS "$@" >"$work/receipt" 2>"$work/error" || return 1
    has_size "$work/receipt" "$size" || return 1
    mkdir -p "$(dirname "$target")"
    mv "$work/receipt" "$target"
}

save() {
    local folder="$1" key size
    shift
    mkdir -p "$folder"
    dump "$work/data.sql" "$@"
    load_into_file "$work/data.sql"
    mv "$work/data.sql" "$folder/data.sql"
    receipt_list "$work/ledger.db" >"$work/receipts.tsv"
    while IFS=$'\t' read -r key size; do
        has_size "$folder/$key" "$size" && continue
        download "$key" "$size" "$folder/$key" "$@" || echo "Could not copy $key" >&2
    done <"$work/receipts.tsv"
}

missing_receipts() {
    local folder="$1" key size
    while IFS=$'\t' read -r key size; do
        has_size "$folder/$key" "$size" || echo "$key"
    done <"$work/receipts.tsv"
}

restore_data() {
    local folder="$1" tables
    shift
    tables="$(schema "$@" | jq length)"
    if [ "$tables" -ne 0 ]; then
        echo "The database is not empty, so nothing was restored" >&2
        return 1
    fi
    wrangler d1 execute DB "$@" --yes --file "$folder/data.sql" >/dev/null
}

check() {
    local folder="$1" missing
    local empty=(--local --persist-to "$work/restored")
    restore_data "$folder" "${empty[@]}"
    dump "$work/restored.sql" "${empty[@]}"
    if ! cmp -s "$folder/data.sql" "$work/restored.sql"; then
        echo "The restored data is not the same as the backup" >&2
        return 1
    fi
    load_into_file "$folder/data.sql"
    receipt_list "$work/ledger.db" >"$work/receipts.tsv"
    missing="$(missing_receipts "$folder")"
    if [ -n "$missing" ]; then
        printf 'Receipts missing from the backup:\n%s\n' "$missing" >&2
        return 1
    fi
    echo "OK: $(sqlite3 "$work/ledger.db" 'SELECT count(*) FROM entries') entries restored the same," \
        "$(wc -l <"$work/receipts.tsv" | tr -d ' ') receipts in the backup"
}

restore() {
    local folder="$1" key size
    check "$folder"
    shift
    restore_data "$folder" "$@"
    while IFS=$'\t' read -r key size; do
        wrangler kv key put "$key" --path "$folder/$key" --binding RECEIPTS "$@" >/dev/null
    done <"$work/receipts.tsv"
    echo "Restored"
}

case "$#:${1:-}" in
    [2-9]:save|[2-9]:check|[2-9]:restore) ;;
    *) echo "Usage: $0 save|check|restore <folder> [Wrangler flags]" >&2; exit 2 ;;
esac
action="$1"
mkdir -p "$2"
folder="$(cd "$2" && pwd)"
shift 2
"$action" "$folder" "$@"
