#!/bin/bash
# usage: ready.sh <output file of watch-green.sh>
# Runs pr-facts.sh for each pull request in the file, side by side, then
# prints the free disk space. "!!" is a fault. Read each "??" line and the rest.
set -uo pipefail
. "$(dirname "$0")/lib.sh"
load_config

[ -s "${1:-}" ] || { echo "usage: ready.sh <output file of watch-green.sh>"; exit 2; }

rows=$(grep -E '^[A-Za-z0-9._-]+#[0-9]+ ' "$1")
mkdir -p "$SCRATCH/facts"

while read -r id slug _
do
  [ -n "$id" ] || continue
  "$HERE/pr-facts.sh" "${id%%#*}" "${id##*#}" "$slug" \
    > "$SCRATCH/facts/${id%%#*}-${id##*#}.txt" 2>&1 < /dev/null &
done <<< "$rows"

wait

while read -r id _
do
  [ -n "$id" ] && cat "$SCRATCH/facts/${id%%#*}-${id##*#}.txt"
done <<< "$rows"

echo "free: $(free_gib) GiB"
