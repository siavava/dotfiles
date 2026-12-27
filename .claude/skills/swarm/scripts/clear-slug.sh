#!/bin/bash
# usage: clear-slug.sh <repo> <slug> <pr or word> <head>
# Moves the folders of a finished package to the trash folder and removes its
# local branch. The head is the commit that merged, or for a solo package or a
# join the last commit that you read. refs/keep/<slug> keeps that head. The
# script stops when an agent works there, or when the folder or the branch
# holds something that the head does not. empty-trash.sh removes the folders.
set -uo pipefail
. "$(dirname "$0")/lib.sh"

[ $# = 4 ] || { echo "usage: clear-slug.sh <repo> <slug> <pr or word> <head>"; exit 2; }

repo=$1; slug=$2; n=$3; head=$4
check_slug "$slug"
check_slug "$n"
load_config "$repo"
place="$WORKTREES/$slug"
tree="$place/$repo"
branch="refs/heads/$slug"
build=()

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
trash="$WORKTREES/.trash/$slug-$n-$(date +%s)"

if [ -d "$place" ]
then
  mkdir -p "$trash/build"
  command mv -f "$place" "$trash/worktree" || keep "the move failed"

  # The build output is large, and empty-trash.sh removes it first.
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

git -C "$REPO_CLONE" worktree prune
[ -n "$tip" ] || exit 0

if git -C "$REPO_CLONE" worktree list --porcelain | grep -qx "branch $branch"
then
  echo "the branch $slug stays: another worktree has it"
else
  git -C "$REPO_CLONE" update-ref -d "$branch" "$tip" && echo "removed the branch $slug"
fi
