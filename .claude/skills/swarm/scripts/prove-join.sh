#!/bin/bash
# usage: prove-join.sh <repo> join-<name> <branch> <branch> ... [-- <command>]
#        prove-join.sh --same <repo> join-<name>
# Merges the base branch and then the branches on origin, in the order given,
# in a worktree of its own, and runs the command on the combined tree. A clean
# merge of the text is not a proof: the command is. With no command it only
# shows the conflicts. It does not push. After a conflict, resolve and commit
# in that worktree and run the same line again. The second form tells if the
# base branch now has the proven tree. PROVE_MINUTES limits the command (60).
set -uo pipefail
. "$(dirname "$0")/lib.sh"

same=0

if [ "${1:-}" = --same ]
then
  same=1
  shift
fi

[ $# -ge 2 ] || { sed -n '2,3p' "$0"; exit 2; }

repo=$1; slug=$2
shift 2
check_slug "$slug"
load_config "$repo"

stop() {
  echo "STOP: $*"
  exit 1
}

# This script commits in the worktree, so it never takes one of a package.
case "$slug" in join-?*) ;; *) stop "'$slug' is not a name join-<name>" ;; esac

tree="$WORKTREES/$slug/$repo"
record="$SCRATCH/$repo-$slug.proof"
held="$SCRATCH/$repo-$slug.held"
git_in_time -C "$REPO_CLONE" fetch -q origin || stop "git fetch failed"
base=$(git -C "$REPO_CLONE" rev-parse "origin/$REPO_BASE")

if [ "$same" = 1 ]
then
  [ -s "$record" ] || stop "no proof at $record"
  proven=$(sed -n 's/^tree //p' "$record")
  now=$(git -C "$REPO_CLONE" rev-parse "$base^{tree}")

  if [ "$proven" = "$now" ]
  then
    echo "same tree ${now:0:8}"
    exit 0
  fi

  echo "NOT the proven tree: ${now:0:8} on $REPO_BASE, ${proven:0:8} in the proof"
  exit 1
fi

names=()

while [ $# -gt 0 ] && [ "$1" != -- ]
do
  names+=("$1")
  shift
done

[ ${#names[@]} -ge 2 ] || stop "give two branches or more"

if [ ! -e "$tree/.git" ]
then
  "$HERE/make-worktrees.sh" "$repo:$slug" || exit 1
  : > "$held"
fi

cd "$tree" || exit 1
[ -f "$held" ] || stop "no list of what $tree holds. Take a new join name"
[ -z "$(git status --porcelain)" ] || stop "files are not committed in $tree"

# The join must hold the branches of this call and no other commits.
while read -r name old
do
  [ -n "$name" ] || continue
  printf '%s\n' "${names[@]}" | grep -qxF "$name" \
    || stop "the join also holds $name. Take a new join name"
  git merge-base --is-ancestor "$old" "origin/$name" \
    || stop "$name no longer holds ${old:0:8}. Take a new join name"
done < "$held"

# usage: take <name in the message> <commit>
take() {
  ! git merge-base --is-ancestor "$2" HEAD || return 0

  if ! git_in_time merge -q --no-edit -m "${MERGE_PREFIX}merge $1 into $slug" "$2"
  then
    echo "CONFLICT with $1 in: $(git diff --name-only --diff-filter=U | tr '\n' ' ')"
    exit 1
  fi
}

take "$REPO_BASE" "$base"
heads=""

for name in "${names[@]}"
do
  head=$(git rev-parse --verify -q "origin/$name") || stop "no branch origin/$name"
  heads="${heads}branch $name $head"$'\n'
  echo "$name $head" >> "$held"
  take "$name" "$head"
  echo "holds $name ${head:0:8}"
done

if [ $# -lt 2 ]
then
  echo "the text merges. This is not a proof: give the command after --"
  exit 0
fi

shift
log="$SCRATCH/$repo-$slug.log"
command rm -f "$record"

if ! timeout -k 30 "$(( ${PROVE_MINUTES:-60} * 60 ))" "$@" > "$log" 2>&1 < /dev/null
then
  echo "FAILED on the combined tree: $*"
  tail -15 "$log"
  exit 1
fi

# The command can change files, and then it did not test the commit.
[ -z "$(git status --porcelain)" ] || stop "the command changed files"
tested=$(git rev-parse 'HEAD^{tree}')
printf 'tree %s\nbase %s\n%scommand %s\n' "$tested" "$base" "$heads" "$*" > "$record"
echo "PROVEN tree ${tested:0:8} on $REPO_BASE ${base:0:8}, record $record"
