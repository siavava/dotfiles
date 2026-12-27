#!/bin/bash
# usage: pr-facts.sh [--local] <repo> <pr> <slug>
# Prints the facts that the operator reads before a merge. A line that starts
# with "!!" is a fault. A line that starts with "??" is text that can be a
# request to wait. Ends with 0, with 1 for a fault, or with 3 when only "??"
# lines are left. --local accepts a check that GitHub did not start when a
# comment proves it (reference/faults.md).
set -uo pipefail
. "$(dirname "$0")/lib.sh"

local_proof=0

if [ "${1:-}" = --local ]
then
  local_proof=1
  shift
fi

[ $# = 3 ] || { echo "usage: pr-facts.sh [--local] <repo> <pr> <slug>"; exit 2; }

repo=$1; n=$2; slug=$3
check_slug "$slug"
load_config "$repo"
tree="$WORKTREES/$slug/$repo"
base="origin/$REPO_BASE"
faults=0
look=0

fault() {
  echo "!! $*"
  faults=1
}

field() {
  jq -r "$JQ_WAIT $1" <<< "$facts"
}

read_pull_request() {
  local fields=headRefOid,headRefName,baseRefName,title,labels,body
  fields=$fields,mergeable,mergeStateStatus,state,statusCheckRollup
  facts=$(ask_gh pr view "$n" --repo "$REPO_GH" --json "$fields") || exit 2
  head=$(field .headRefOid)
  title=$(field .title)

  echo "== $repo#$n $(field .headRefName) $(field .mergeStateStatus) head=$head"
  echo "title(${#title}): $title"
  [ "$(field .state)" = OPEN ] || fault "state $(field .state)"
  [ "$(field .headRefName)" = "$slug" ] || fault "the branch is not $slug"
  [ "$(field .baseRefName)" = "$REPO_BASE" ] || fault "base $(field .baseRefName)"
  [ "$(field .mergeable)" != CONFLICTING ] || fault "GitHub reports a conflict"
  grep -qE "$TITLE_RE" <<< "$title" || fault "the title is not in the commit style"
}

read_checks() {
  local ok skipped pending total red why

  read -r ok skipped pending total <<< "$(field '
    .statusCheckRollup | map(.conclusion // .state // "")
    | [(map(select(. == "SUCCESS")) | length),
       (map(select(. == "SKIPPED" or . == "NEUTRAL")) | length),
       (map(select(. == "" or . == "PENDING" or . == "EXPECTED")) | length),
       length] | map(tostring) | join(" ")')"
  red=$((total - ok - skipped - pending))
  echo "checks: ok=$ok skipped=$skipped pending=$pending red=$red total=$total"

  [ "$total" -ge "$REPO_MIN_CHECKS" ] \
    || fault "$total checks, and a full list has $REPO_MIN_CHECKS"
  [ "$pending" = 0 ] || fault "$pending checks did not end"

  if [ "$local_proof" = 1 ]
  then
    read_local_proof "$red"
    return
  fi

  [ "$red" = 0 ] || fault "a check is red"
  why=$(runs_fault "$head")
  [ -z "$why" ] || fault "$why"
}

# Each red check must be a job with no step, which GitHub did not start. The
# newest comment of this account for the head must name it and end in a pass.
read_local_proof() {
  local rows me comment end id name steps dead=0

  rows=$(ask_gh api "repos/$REPO_GH/commits/$head/check-runs?per_page=100" --paginate \
    --jq '.check_runs[] | select(.conclusion | IN("success", "skipped", "neutral") | not)
      | "\(.conclusion)|\(.id)|\(.name)"') || { fault "the checks are not known"; return; }
  me=$(ask_gh api user --jq .login) || { fault "the account is not known"; return; }
  comment=$(ask_gh api "repos/$REPO_GH/issues/$n/comments?per_page=100" --paginate \
    --jq ".[] | select(.user.login == \"$me\")
      | select(.body | startswith(\"LOCAL VERIFIED $head\")) | .body")

  grep -q '^RESULT: ALL PASS' <<< "$comment" \
    || fault "no comment LOCAL VERIFIED for this head with RESULT: ALL PASS"

  while IFS='|' read -r end id name
  do
    [ -n "$id" ] || continue
    steps=$(ask_gh api "repos/$REPO_GH/actions/jobs/$id" --jq '.steps | length')
    [ "$steps" = 0 ] || fault "$name ran and ended with $end"
    grep -qF "\`$name\`" <<< "$comment" || fault "the comment does not name $name"
    dead=$((dead + 1))
  done <<< "$rows"

  [ "$dead" = "$1" ] || fault "$1 checks are red, and $dead of them are jobs"
  echo "local proof: $dead jobs that GitHub did not start"
}

read_body() {
  local body text section labels waits="$MSGS/$n.waits"

  text=$(field '.body | wait_first')
  [ -z "$text" ] || fault "the body asks to wait: $text"
  text=$(field '.body | wait_lower')
  [ -z "$text" ] || { echo "?? can be a request to wait: $text"; look=1; }

  labels=$(field '[.labels[].name] | join(" ")')
  echo "labels: ${labels:-none}"
  ! grep -qiE '(do|not)[-_ ]*(not|to)?[-_ ]*merge|on[-_ ]hold|blocked' <<< "$labels" \
    || fault "a label asks to wait"
  [ ! -s "$waits" ] || fault "the closer waits for: $(head -1 "$waits") ($waits)"

  body=$(field .body)
  ! grep -qiE "$ATTRIBUTION_RE" <<< "$body" || fault "attribution in the body"
  text=$(grep -iEo -m1 ".{0,40}($NARRATION_RE).{0,40}" <<< "$body" | head -1)
  [ -z "$text" ] || fault "the body tells who asked: $text"

  for section in $SECTIONS
  do
    grep -qE "^## $section" <<< "$body" || fault "the body has no section $section"
  done
}

# The rules for the squash message are those of the operator skill.
read_message() {
  local file="$MSGS/$n.body" shorter="$MSGS/$n.subject" subject="$title (#$n)" text

  if [ -s "$shorter" ]
  then
    ! grep -qF "#$n" "$shorter" || fault "the subject file holds the number"
    subject="$(head -1 "$shorter") (#$n)"
  fi

  echo "subject: $subject"
  [ ${#subject} -le "$TITLE_MAX" ] || fault "the subject has ${#subject} characters"
  [ -s "$file" ] || { fault "no squash message at $file"; return; }

  text=$(grep -viE '^co-authored-by: evilalt ' "$file" | grep .)
  echo "message(${#text}): $text"
  [ "$(wc -l <<< "$text" | tr -d ' ')" = 1 ] || fault "the message is not one paragraph"
  [ ${#text} -le 600 ] || fault "the message has ${#text} characters"
  ! grep -qE '^[[:space:]]*([-*]|[0-9]+\.) ' <<< "$text" || fault "the message is a list"
  ! grep -qiE "$ATTRIBUTION_RE" "$file" || fault "attribution in the message"
}

# A merge must not bring in a package that did not merge itself.
read_stack() {
  local waits rows other sha all own

  waits=$(python3 -B "$HERE/plan.py" waits "$repo" "$slug") \
    || fault "the waits of the package are not known"
  [ -z "$waits" ] || fault "the package waits for: $(tr '\n' ' ' <<< "$waits")"

  rows=$(ask_gh pr list --repo "$REPO_GH" --state open --limit 100 \
    --json number,headRefOid --jq '.[] | "\(.number) \(.headRefOid)"') \
    || fault "the open pull requests are not known"

  while read -r other sha
  do
    [ -n "$other" ] && [ "$other" != "$n" ] || continue
    git -C "$tree" cat-file -e "$sha" 2> /dev/null || continue
    # The branch above this one holds this head, and that is correct.
    ! git -C "$tree" merge-base --is-ancestor "$head" "$sha" || continue
    all=$(git -C "$tree" rev-list --count "$base..$sha")
    own=$(git -C "$tree" rev-list --count "$base..$sha" "^$head")
    [ "$all" = "$own" ] || fault "the branch holds commits of the open $repo#$other"
  done <<< "$rows"
}

read_branch() {
  local here dirty me unsigned long

  here=$(git -C "$tree" rev-parse HEAD)
  dirty=$(git -C "$tree" status --porcelain | wc -l | tr -d ' ')
  [ "$here" = "$head" ] || fault "the worktree is at ${here:0:8}: a fix can be in progress"
  [ "$dirty" = 0 ] || fault "$dirty files are not committed"

  echo "commits: $(git -C "$tree" log --format='%G? %ae' "$base..$head" \
    | sort | uniq -c | tr -s ' ' | tr '\n' ';')"
  me=$(git -C "$tree" config user.email)
  unsigned=$(git -C "$tree" log --format='%G? %h %ae' "$base..$head" \
    | awk -v me="$me" '$3 == me && $1 != "G" {print $2 "=" $1}' | tr '\n' ' ')
  [ -z "$unsigned" ] || fault "authored commits with no good signature: $unsigned"
  ! git -C "$tree" log --format=%B "$base..$head" | grep -qiE "$ATTRIBUTION_RE" \
    || fault "attribution in a commit"

  long=$(git -C "$tree" diff "$base...$head" | grep '^+' | grep -v '^+++' \
    | awk -v max="$MAX_COLUMNS" 'length > max + 1' | wc -l | tr -d ' ')
  echo "added lines over $MAX_COLUMNS columns: $long"
  echo "stat:$(git -C "$tree" diff --shortstat "$base...$head")"
  echo "areas: $(git -C "$tree" diff --name-only "$base...$head" \
    | awk -F/ '{ if (NF > 2) print $1 "/" $2; else print $1 }' \
    | sort | uniq -c | sort -rn | head -14 | tr -s ' ' | tr '\n' ';')"
}

folders() {
  git -C "$tree" diff --name-only "$1" | sed -E 's#^[^/]*$#.#; s#/[^/]*$##' | sort -u
}

# A branch behind its base can merge as text and still be wrong.
read_base() {
  local behind shared proof

  behind=$(git -C "$tree" rev-list --count "$head..$base")

  if [ "$behind" -gt 0 ]
  then
    shared=$(comm -12 <(folders "$base...$head") <(folders "$head...$base"))
    echo "behind by $behind. Folders changed on both sides:" \
      "$(tr '\n' ' ' <<< "${shared:-none}")"
    git -C "$tree" merge-tree --write-tree "$head" "$base" > /dev/null 2>&1 \
      || fault "conflicts with $base"
  fi

  for proof in "$SCRATCH/$repo"-join-*.proof
  do
    grep -q "^branch $slug " "$proof" 2> /dev/null || continue
    grep -q "^branch $slug $head$" "$proof" \
      || fault "${proof##*/} proves another head of this branch"
    grep -q "^base $(git -C "$tree" rev-parse "$base")$" "$proof" \
      || echo "note: the base branch moved after ${proof##*/}"
  done
}

read_pull_request
read_checks
read_body
read_message

if [ ! -e "$tree/.git" ]
then
  fault "no worktree at $tree, so the branch was not read"
  exit 1
fi

git_in_time -C "$tree" fetch -q origin \
  || fault "git fetch failed, so the facts below can be old"
git -C "$tree" cat-file -e "$head" 2> /dev/null \
  || { fault "the head is not in the worktree"; exit 1; }

read_stack
read_branch
read_base

agents=$(python3 -B "$HERE/agents.py" on "$slug" 2>&1)
case $? in
  0) echo "agents at work here: $agents" ;;
  1) ;;
  *) fault "the agents are not known: $(tail -1 <<< "$agents")" ;;
esac

[ "$faults" = 0 ] || exit 1
[ "$look" = 0 ] || exit 3
exit 0
