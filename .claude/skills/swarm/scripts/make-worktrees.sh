#!/bin/bash
# usage: make-worktrees.sh <repo>:<slug>[:<start>] ...
# Makes one worktree for each package at <worktrees>/<slug>/<repo>. The start
# is a branch or a commit, and its default is the base branch on origin.
# Repositories run side by side, and the worktrees of one repository in turn.
set -uo pipefail
. "$(dirname "$0")/lib.sh"

[ $# -gt 0 ] || { echo "usage: make-worktrees.sh <repo>:<slug>[:<start>] ..."; exit 2; }

make_one() {
  local slug=$1 start=$2 folder

  check_slug "$slug"
  folder="$WORKTREES/$slug/$repo"
  mkdir -p "$WORKTREES/$slug"

  if ! git -C "$REPO_CLONE" worktree add -q --no-track -b "$slug" \
    "$folder" "$start"
  then
    echo "FAILED $slug/$repo"
    return 1
  fi

  # The clone of a submodule holds its own core.worktree, and a new worktree
  # shows each file as deleted until it has one too.
  if [ "$REPO_PIN_WORKTREE" = 1 ]
  then
    git -C "$folder" config extensions.worktreeConfig true
    git -C "$folder" config --worktree core.worktree "$folder"
  fi

  echo "$slug/$repo at $(git -C "$folder" log -1 --format=%h)" \
    "dirty=$(git -C "$folder" status --porcelain | wc -l | tr -d ' ')"
}

make_all() {
  local repo=$1 bad=0 item slug start
  shift
  load_config "$repo"
  git_in_time -C "$REPO_CLONE" fetch -q origin || return 1

  for item in "$@"
  do
    case "$item" in "$repo":*) ;; *) continue ;; esac

    IFS=: read -r _ slug start <<< "$item"
    make_one "$slug" "${start:-origin/$REPO_BASE}" || bad=1
  done

  return "$bad"
}

load_config
free=$(free_gib)

if [ "$free" -lt "$MIN_FREE_GIB" ]
then
  echo "STOP: $free GiB free, and the floor is $MIN_FREE_GIB"
  exit 1
fi

pids=""

for name in $(printf '%s\n' "$@" | cut -d: -f1 | sort -u)
do
  make_all "$name" "$@" &
  pids="$pids $!"
done

code=0

for pid in $pids
do
  wait "$pid" || code=1
done

exit "$code"
