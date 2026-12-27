#!/bin/bash
# usage: worktree.sh make <repo>:<slug>[:<start>] ...
#        worktree.sh clear <repo> <slug> <pr or word> <head>
#        worktree.sh later
#        worktree.sh trash [hours]
#
# make   Makes one worktree for each package at <worktrees>/<slug>/<repo>. The
#        start is a branch or a commit, by default the base branch on origin.
# clear  Moves the folders of a finished package to the trash and removes its
#        local branch. The head is the commit that merged, or for a solo package
#        or a join the last commit that you read. refs/keep/<slug> keeps it. It
#        stops when an agent works there, or when the folder or the branch holds
#        something that the head does not.
# later  Clears each merged package of later.txt whose agent ended, then empties
#        the old part of the trash.
# trash  Removes the build output in the trash, and each whole folder after 24
#        hours or the hours that you give.
set -uo pipefail
. "$(dirname "$0")/lib.sh"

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

make_in_repo() {
  local repo=$1 bad=0 item slug start
  shift
  use_repo "$repo"
  git_in_time -C "$REPO_CLONE" fetch -q origin || return 1

  for item in "$@"
  do
    case "$item" in "$repo":*) ;; *) continue ;; esac

    IFS=: read -r _ slug start <<< "$item"
    make_one "$slug" "${start:-origin/$REPO_BASE}" || bad=1
  done

  return "$bad"
}

# Repositories run side by side, and the worktrees of one repository in turn.
make_all() {
  local free name pid pids="" code=0

  [ $# -gt 0 ] || usage
  free=$(free_gib)

  if [ "$free" -lt "$MIN_FREE_GIB" ]
  then
    echo "STOP: $free GiB free, and the floor is $MIN_FREE_GIB"
    exit 1
  fi

  for name in $(printf '%s\n' "$@" | cut -d: -f1 | sort -u)
  do
    make_in_repo "$name" "$@" &
    pids="$pids $!"
  done

  for pid in $pids
  do
    wait "$pid" || code=1
  done

  return "$code"
}

keep() {
  echo "KEPT $slug: $*"
  exit 1
}

# Tells if a path that git ignores is build output, so that it can go.
is_build() {
  local name

  for name in $CLEAN_IGNORED
  do
    case "/$1/" in */"$name"/*) return 0 ;; esac
  done

  return 1
}

# Stops when the folder holds unknown work. Fills the list of the build output.
check_tree() {
  local extra changes row

  [ -e "$tree/.git" ] || keep "$place holds no worktree of $repo"
  extra=$(command ls -A "$place" | grep -vxF "$repo" | tr '\n' ' ')
  [ -z "$extra" ] || keep "$place also holds: $extra"
  [ "$(git -C "$tree" symbolic-ref -q --short HEAD)" = "$slug" ] \
    || keep "the worktree is not on the branch"
  changes=$(git -C "$tree" status --porcelain --ignored) || keep "git status failed"

  while IFS= read -r row
  do
    case "$row" in
      "") ;;
      '!! '*)
        row=${row#'!! '}
        is_build "${row%/}" || keep "git ignores $row, and it is not build output"
        build+=("${row%/}")
        ;;
      *) keep "files are not committed" ;;
    esac
  done <<< "$changes"
}

move_to_trash() {
  local trash i
  trash="$WORKTREES/.trash/$slug-$n-$(date +%s)"

  if [ -d "$place" ]
  then
    mkdir -p "$trash/build"
    command mv -f "$place" "$trash/worktree" || keep "the move failed"

    # The build output is large, and "trash" removes it first.
    for i in ${build[@]+"${!build[@]}"}
    do
      command mv -f "$trash/worktree/$repo/${build[$i]}" "$trash/build/$i"
    done
  fi

  if [ -d "$SCRATCH/work/$slug" ]
  then
    mkdir -p "$trash"
    command mv -f "$SCRATCH/work/$slug" "$trash/scratch"
  fi
}

# Runs in a subshell, so "keep" ends only this package.
clear_one() (
  [ $# = 4 ] || usage
  repo=$1; slug=$2; n=$3; head=$4
  check_slug "$slug"
  check_slug "$n"
  use_repo "$repo"
  place="$WORKTREES/$slug"
  tree="$place/$repo"
  branch="refs/heads/$slug"
  build=()

  head=$(git -C "$REPO_CLONE" rev-parse --verify -q "$head^{commit}") \
    || keep "the head is not in the clone"
  python3 -B "$HERE/agents.py" on "$slug" > /dev/null 2>&1
  [ $? = 1 ] || keep "an agent works there, or the agents are not known"
  [ ! -d "$place" ] || check_tree
  tip=$(git -C "$REPO_CLONE" rev-parse --verify -q "$branch")

  if [ -n "$tip" ]
  then
    git -C "$REPO_CLONE" merge-base --is-ancestor "$tip" "$head" \
      || keep "the branch holds a commit that is not in the merged head"
  fi

  git -C "$REPO_CLONE" update-ref "refs/keep/$slug" "$head" || keep "no ref was written"
  move_to_trash
  git -C "$REPO_CLONE" worktree prune
  [ -n "$tip" ] || exit 0

  if git -C "$REPO_CLONE" worktree list --porcelain | grep -qx "branch $branch"
  then
    echo "the branch $slug stays: another worktree has it"
  else
    git -C "$REPO_CLONE" update-ref -d "$branch" "$tip" && echo "removed the branch $slug"
  fi
)

clear_later() {
  local list="$STATE/later.txt" rows repo slug n head

  if [ -s "$list" ]
  then
    rows=$(sort -u "$list")

    while read -r repo slug n head
    do
      if clear_one "$repo" "$slug" "$n" "$head" < /dev/null
      then
        grep -vxF "$repo $slug $n $head" "$list" > "$list.new"
        command mv -f "$list.new" "$list"
        echo "cleared $repo $slug"
      else
        echo "still there: $repo $slug"
      fi
    done <<< "$rows"
  fi

  empty_trash
}

empty_trash() {
  local oldest=$(( $(date +%s) - ${1:-24} * 3600 )) kept=0 folder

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
}

command=${1:-}
[ $# = 0 ] || shift

case "$command" in
  make | clear | later | trash) load_config ;;
  *) usage ;;
esac

case "$command" in
  make) make_all "$@" ;;
  clear) clear_one "$@" ;;
  later) clear_later ;;
  trash) empty_trash "$@" ;;
esac
