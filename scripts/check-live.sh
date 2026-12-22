#!/usr/bin/env bash
# Checks that the live site is up and refuses a visitor who is not signed in.
# Used after every deploy, and by hand after a change to the sign-in settings.
#
# Usage: check-live.sh https://ledger.example.com

set -euo pipefail

url="${1%/}"

status_without_sign_in() {
    curl --silent --output /dev/null --max-time 10 --write-out '%{http_code}' "$url/api/lists" || true
}

report() {
    case "$1" in
        302|401|403) echo "OK: the site is up and asks for sign-in (HTTP $1)" ;;
        200) echo "DANGER: the data is open to anyone (HTTP 200). Turn on Access now." >&2; return 1 ;;
        *) echo "The site is not answering as expected (HTTP $1)" >&2; return 1 ;;
    esac
}

for _ in 1 2 3; do
    status="$(status_without_sign_in)"
    case "$status" in 200|302|401|403) break ;; esac
    sleep 3
done
report "$status"
