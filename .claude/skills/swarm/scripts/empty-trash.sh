#!/bin/bash
# usage: empty-trash.sh [hours]
# Removes the build output of each folder that clear-slug.sh moved to the
# trash, and the whole folder after 24 hours or the hours that you give.
set -uo pipefail
. "$(dirname "$0")/lib.sh"
load_config

oldest=$(( $(date +%s) - ${1:-24} * 3600 ))
kept=0

for folder in "$WORKTREES"/.trash/*
do
  [ -d "$folder" ] && [ ! -L "$folder" ] || continue
  [[ "${folder##*/}" =~ ^[A-Za-z0-9._-]+-([0-9]{10})$ ]] || continue

  if [ "${BASH_REMATCH[1]}" -le "$oldest" ]
  then
    command rm -rf "${folder:?}"
  else
    command rm -rf "${folder:?}/build"
    kept=$((kept + 1))
  fi
done

echo "trash: $kept folders kept, free: $(free_gib) GiB"
