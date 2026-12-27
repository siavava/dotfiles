#!/bin/bash
# usage: land.sh [option ...] <repo> <pr> <slug> <head> "<ledger note>" [id ...]
# Merges one pull request at the full hash that you read in pr-facts.sh. Then
# it levels the clone, records the packages, removes the worktree or notes it
# for later, and writes the ledger. Name each package that the pull request
# delivers. With no id, the package of the branch is recorded.
#   --word "<text>"       the user's words that allow this merge. Required when
#                         the repository has "merge": "ask", and with --local
#   --not-a-wait "<why>"  you read the "??" line, and it is not a request
#   --local               a comment proves the jobs that GitHub did not start
#   --after               the merge is done: do only the steps after it
# Give the call 10 minutes. After a stop in the middle, use --after.
set -uo pipefail
. "$(dirname "$0")/lib.sh"

word=""; reason=""; after=0; proof=()

while :
do
  case "${1:-}" in
    --word) word=${2:-}; shift 2 || exit 2 ;;
    --not-a-wait) reason=${2:-}; shift 2 || exit 2 ;;
    --local) proof=(--local); shift ;;
    --after) after=1; shift ;;
    *) break ;;
  esac
done

[ $# -ge 5 ] || { sed -n '2,3p' "$0"; exit 2; }

repo=$1; n=$2; slug=$3; head=$4; note=$5
shift 5
check_slug "$slug"
check_slug "$n"
load_config "$repo"

stop() {
  echo "$repo#$n STOP: $*"
  exit 1
}

[[ "$head" =~ ^[0-9a-f]{40}$ ]] || stop "give the full hash of the head that you read"

ids="$*"
[ -n "$ids" ] || ids=$(python3 -B "$HERE/plan.py" id "$repo" "$slug" | tr '\n' ' ')

if [ -n "${ids// /}" ]
then
  # shellcheck disable=SC2086
  python3 -B "$HERE/plan.py" check-done "$repo#$n" $ids || stop "a package id is wrong"
fi

# Prints the state, the head and the squash commit.
view() {
  ask_gh pr view "$n" --repo "$REPO_GH" --json state,headRefOid,mergeCommit \
    --jq '"\(.state) \(.headRefOid) \(.mergeCommit.oid // "-")"'
}

merge_it() {
  local facts code title subject

  if [ -z "$word" ] && { [ "$REPO_MERGE" != green ] || [ ${#proof[@]} -gt 0 ]; }
  then
    stop "this merge needs the word of the user: --word \"<the user's words>\""
  fi

  facts=$("$HERE/pr-facts.sh" ${proof[@]+"${proof[@]}"} "$repo" "$n" "$slug")
  code=$?

  if [ "$code" != 0 ] && { [ "$code" != 3 ] || [ -z "$reason" ]; }
  then
    grep -E '^(!!|\?\?)' <<< "$facts"
    stop "the merge check did not pass"
  fi

  grep -q " head=$head$" <<< "$facts" || stop "the live head is not the one that you read"

  title=$(ask_gh pr view "$n" --repo "$REPO_GH" --json title --jq .title) \
    || stop "no answer from GitHub"
  subject="$title (#$n)"
  [ ! -s "$MSGS/$n.subject" ] || subject="$(head -1 "$MSGS/$n.subject") (#$n)"

  GH_SECONDS=120 ask_gh pr merge "$n" --repo "$REPO_GH" --squash \
    --match-head-commit "$head" --subject "$subject" \
    --body-file "$MSGS/$n.body" 2>&1 | tail -3
}

[ "$after" = 1 ] || merge_it

read -r state merged squash <<< "$(view)"
[ "$state" = MERGED ] || stop "state ${state:-not known}. When it is merged, use --after"
[ "$merged" = "$head" ] || stop "it merged at $merged, and you read $head"
echo "$repo#$n merged as ${squash:0:8}, branch head ${head:0:8}"

git_in_time -C "$REPO_CLONE" fetch -q origin --prune || echo "!! git fetch failed"

# Moves the clone only when it stands on the base branch and is clean.
if [ "$REPO_LEVEL" = 1 ]
then
  on=$(git -C "$REPO_CLONE" symbolic-ref -q --short HEAD)

  if [ "$on" != "$REPO_BASE" ] || [ -n "$(git -C "$REPO_CLONE" status --porcelain -uno)" ]
  then
    echo "!! the clone is on ${on:-no branch} or has changes, and it was not levelled"
  else
    git -C "$REPO_CLONE" merge -q --ff-only "origin/$REPO_BASE" \
      || echo "!! the clone was not levelled"
  fi
fi

# Branches that stand on this one need its last head for join-squash.sh.
git -C "$REPO_CLONE" update-ref "refs/keep/$slug" "$head" \
  || echo "!! refs/keep/$slug was not written"

if [ -n "${ids// /}" ]
then
  # shellcheck disable=SC2086
  python3 -B "$HERE/plan.py" "done" "$repo#$n" $ids || echo "!! the packages were not recorded"
else
  echo "no package recorded"
fi

if "$HERE/clear-slug.sh" "$repo" "$slug" "$n" "$head"
then
  place="Worktree removed"
else
  echo "$repo $slug $n $head" >> "$STATE/later.txt"
  place="The worktree stays for now"
fi

# plan.py restore reads this form.
if grep -qF " merged $repo#$n " "$LEDGER"
then
  echo "the ledger already has the merge"
else
  log_line "merged $repo#$n ${squash:0:8}: ${ids:+[${ids% }] }$note. $place" \
    "${word:+The user: \"$word\"}${reason:+ Read as no wait: $reason}"
fi

python3 -B "$HERE/plan.py" next | grep '^READY'
echo "free: $(free_gib) GiB"
