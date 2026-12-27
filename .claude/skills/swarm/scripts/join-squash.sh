#!/bin/bash
# usage: join-squash.sh <repo> <slug> <last head of the lower branch> <squash>
# Joins a stacked branch to the base branch after the squash merge of the
# branch below it. The base branch can have other commits before the squash.
# It makes commits only: it does not push. It stops while an agent works in the
# worktree, because it moves HEAD there. land.sh keeps the last head of each
# merged branch at refs/keep/<slug>.
set -uo pipefail
. "$(dirname "$0")/lib.sh"

[ $# = 4 ] || { echo "usage: join-squash.sh <repo> <slug> <last head> <squash>"; exit 2; }

repo=$1; slug=$2; lower=$3; squash=$4
check_slug "$slug"
load_config "$repo"
python3 -B "$HERE/agents.py" on "$slug"
[ $? = 1 ] || { echo "STOP: an agent works in $slug, or the agents are not known"; exit 1; }
cd "$WORKTREES/$slug/$repo" || exit 1

[ -z "$(git status --porcelain)" ] || { echo "STOP: files are not committed"; exit 1; }
git_in_time fetch -q origin || exit 1

before=$(git rev-parse --verify -q "$squash^") || { echo "STOP: no commit $squash"; exit 1; }
want=$(git rev-parse "$squash^{tree}")
got=$(git merge-tree --write-tree "$lower" "$before" | head -1)

if [ "$got" != "$want" ]
then
  echo "STOP: the squash is not the lower branch plus the base"
  exit 1
fi

# The last merge keeps the tree of this branch, so the branch must first hold
# the last head of the lower branch and all that came before the squash.
take() {
  git merge-base --is-ancestor "$1" HEAD && return 0

  if ! git_in_time merge -q --no-edit -m "$MERGE_PREFIX$2" "$1"
  then
    echo "CONFLICT in: $(git diff --name-only --diff-filter=U | tr '\n' ' ')"
    echo "Resolve and commit, then run this script again."
    exit 1
  fi
}

take "$lower" "merge the last head of the lower branch into $slug"
take "$before" "merge $REPO_BASE into $slug"

if ! git merge-base --is-ancestor "$squash" HEAD
then
  git_in_time merge -q -s ours --no-edit \
    -m "${MERGE_PREFIX}join the squash of the lower branch" "$squash" || exit 1
fi

echo "joined at $(git log -1 --format='%h %G?')"
git diff --stat "$squash" HEAD | tail -5
