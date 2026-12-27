#!/bin/bash
# usage: join.sh prove <repo> join-<name> <branch> <branch> ... [-- <command>]
#        join.sh same <repo> join-<name>
#        join.sh squash <repo> <slug> <last head of the lower branch> <squash>
#
# prove   Merges the base branch and then the branches on origin, in the order
#         given, in a worktree of its own, and runs the command on the combined
#         tree. With no command it only shows the conflicts. PROVE_MINUTES
#         limits the command (60).
# same    Tells if the base branch now has the proven tree.
# squash  Joins a stacked branch to the base branch after the squash merge of
#         the branch below it. The base branch can have other commits before the
#         squash. land.sh keeps the last head of each merged branch at
#         refs/keep/<slug>. It stops while an agent works in the worktree,
#         because it moves HEAD there.
#
# Each form makes commits only and does not push. After a conflict, resolve and
# commit in the worktree, then run the same line again.
set -uo pipefail
. "$(dirname "$0")/lib.sh"

stop() {
  echo "STOP: $*"
  exit 1
}

# usage: take <name in the message> <commit>
take() {
  ! git merge-base --is-ancestor "$2" HEAD || return 0

  if ! git_in_time merge -q --no-edit -m "${MERGE_PREFIX}merge $1 into $slug" "$2"
  then
    echo "CONFLICT with $1 in: $(git diff --name-only --diff-filter=U | tr '\n' ' ')"
    echo "Resolve and commit, then run the same line again."
    exit 1
  fi
}

# prove commits in the worktree, so it never takes one of a package.
open_join() {
  case "$slug" in join-?*) ;; *) stop "'$slug' is not a name join-<name>" ;; esac

  tree="$WORKTREES/$slug/$repo"
  record="$SCRATCH/$repo-$slug.proof"
  git_in_time -C "$REPO_CLONE" fetch -q origin || stop "git fetch failed"
  base=$(git -C "$REPO_CLONE" rev-parse "origin/$REPO_BASE")
}

same() {
  local proven now

  open_join
  [ -s "$record" ] || stop "no proof at $record"
  proven=$(sed -n 's/^tree //p' "$record")
  now=$(git -C "$REPO_CLONE" rev-parse "$base^{tree}")

  if [ "$proven" != "$now" ]
  then
    echo "NOT the proven tree: ${now:0:8} on $REPO_BASE, ${proven:0:8} in the proof"
    exit 1
  fi

  echo "same tree ${now:0:8}"
}

# The join must hold the branches of this call and no other commits.
check_held() {
  local name old

  [ -f "$held" ] || stop "no list of what $tree holds. Take a new join name"
  [ -z "$(git status --porcelain)" ] || stop "files are not committed in $tree"

  while read -r name old
  do
    [ -n "$name" ] || continue
    printf '%s\n' "${names[@]}" | grep -qxF "$name" \
      || stop "the join also holds $name. Take a new join name"
    git merge-base --is-ancestor "$old" "origin/$name" \
      || stop "$name no longer holds ${old:0:8}. Take a new join name"
  done < "$held"
}

prove() {
  local names=() held="$SCRATCH/$repo-$slug.held" name head heads="" log tested

  open_join

  while [ $# -gt 0 ] && [ "$1" != -- ]
  do
    names+=("$1")
    shift
  done

  [ ${#names[@]} -ge 2 ] || stop "give two branches or more"

  if [ ! -e "$tree/.git" ]
  then
    "$HERE/worktree.sh" make "$repo:$slug" || exit 1
    : > "$held"
  fi

  cd "$tree" || exit 1
  check_held
  take "$REPO_BASE" "$base"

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
}

join_squash() {
  local lower=$1 squash=$2 before want got

  python3 -B "$HERE/agents.py" on "$slug"
  [ $? = 1 ] || stop "an agent works in $slug, or the agents are not known"
  cd "$WORKTREES/$slug/$repo" || exit 1
  [ -z "$(git status --porcelain)" ] || stop "files are not committed"
  git_in_time fetch -q origin || stop "git fetch failed"

  before=$(git rev-parse --verify -q "$squash^") || stop "no commit $squash"
  want=$(git rev-parse "$squash^{tree}")
  got=$(git merge-tree --write-tree "$lower" "$before" | head -1)
  [ "$got" = "$want" ] || stop "the squash is not the lower branch plus the base"

  # The last merge keeps the tree of this branch, so the branch must first hold
  # the last head of the lower branch and all that came before the squash.
  take "the last head of the lower branch" "$lower"
  take "$REPO_BASE" "$before"

  if ! git merge-base --is-ancestor "$squash" HEAD
  then
    git_in_time merge -q -s ours --no-edit \
      -m "${MERGE_PREFIX}join the squash of the lower branch" "$squash" || exit 1
  fi

  echo "joined at $(git log -1 --format='%h %G?')"
  git diff --stat "$squash" HEAD | tail -5
}

[ $# -ge 3 ] || usage
command=$1; repo=$2; slug=$3
shift 3

case "$command $#" in
  "prove "* | "same 0" | "squash 2") ;;
  *) usage ;;
esac

check_slug "$slug"
load_config
use_repo "$repo"

case "$command" in
  prove) prove "$@" ;;
  same) same ;;
  squash) join_squash "$@" ;;
esac
