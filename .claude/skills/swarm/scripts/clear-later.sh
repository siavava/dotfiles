#!/bin/bash
# usage: clear-later.sh
# Clears each merged package of later.txt whose agent ended, then removes the
# old folders of the trash.
set -uo pipefail
. "$(dirname "$0")/lib.sh"
load_config

list="$STATE/later.txt"

if [ -s "$list" ]
then
  rows=$(sort -u "$list")

  while read -r repo slug n head
  do
    if "$HERE/clear-slug.sh" "$repo" "$slug" "$n" "$head" < /dev/null
    then
      grep -vxF "$repo $slug $n $head" "$list" > "$list.new"
      command mv -f "$list.new" "$list"
      echo "cleared $repo $slug"
    else
      echo "still there: $repo $slug"
    fi
  done <<< "$rows"
fi

"$HERE/empty-trash.sh"
