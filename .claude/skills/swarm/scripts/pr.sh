#!/bin/bash
# usage: pr.sh watch [minutes]
#        pr.sh ready <output file of pr.sh watch>
#        pr.sh facts [--local] <repo> <pr> <slug>
#        pr.sh ci [repo ...]
#
# watch  Waits until a pull request can go to the merge check, prints each one
#        as "repo#number branch checks=N" and ends with 0. Ends with 1 after
#        the deadline (45 minutes by default). In both cases it also prints
#        each other open pull request of the swarm with the reason why it is
#        not ready.
# ready  Prints the facts of each pull request in the file, then the free disk
#        space.
# facts  Prints what the operator reads before a merge. "!!" starts a fault.
#        "??" starts a text that can be a request to wait. Ends with 0, with 1
#        for a fault, or with 3 when only "??" lines are left. --local accepts
#        a check that GitHub did not start when a comment proves it
#        (phases/faults.md).
# ci     Prints for each open pull request the checks that passed, that run,
#        that ended in another way, and that GitHub did not start. A job that
#        did not start failed with no step.
set -uo pipefail
. "$(dirname "$0")/lib.sh"

fault() {
  echo "!! $*"
  faults=1
}

field() {
  jq -r "$JQ_WAIT $1" <<< "$facts"
}

read_pull_request() {
  local fields=headRefOid,headRefName,baseRefName,title,labels,body
  local branch target state merge_state mergeable
  fields=$fields,mergeable,mergeStateStatus,state,statusCheckRollup
  facts=$(ask_gh pr view "$n" --repo "$REPO_GH" --json "$fields") || exit 2

  for name in head branch target state merge_state mergeable title
  do
    IFS= read -r "${name?}"
  done <<< "$(field '.headRefOid, .headRefName, .baseRefName, .state,
    .mergeStateStatus, .mergeable, .title')"

  echo "== $repo#$n $branch $merge_state head=$head"
  echo "title(${#title}): $title"
  [ "$state" = OPEN ] || fault "state $state"
  [ "$branch" = "$slug" ] || fault "the branch is not $slug"
  [ "$target" = "$REPO_BASE" ] || fault "base $target"
  [ "$mergeable" != CONFLICTING ] || fault "GitHub reports a conflict"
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

# Prints the number and the head of each open pull request.
open_heads() {
  ask_gh pr list --repo "$REPO_GH" --state open --limit 100 \
    --json number,headRefOid --jq '.[] | "\(.number) \(.headRefOid)"'
}

# A merge must not bring in a package that did not merge itself.
read_stack() {
  local waits rows other sha all own

  waits=$(python3 -B "$HERE/plan.py" waits "$repo" "$slug") \
    || fault "the waits of the package are not known"
  [ -z "$waits" ] || fault "the package waits for: $(tr '\n' ' ' <<< "$waits")"

  rows=$(cat "$shared/$repo.heads" 2> /dev/null || open_heads) \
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

facts() {
  local local_proof=0 repo n slug head title facts tree base faults=0 look=0 agents name

  if [ "${1:-}" = --local ]
  then
    local_proof=1
    shift
  fi

  [ $# = 3 ] || usage
  repo=$1; n=$2; slug=$3
  check_slug "$slug"
  use_repo "$repo"
  tree="$WORKTREES/$slug/$repo"
  base="origin/$REPO_BASE"

  read_pull_request
  read_checks
  read_body
  read_message

  if [ ! -e "$tree/.git" ]
  then
    fault "no worktree at $tree, so the branch was not read"
    exit 1
  fi

  [ -e "$shared/$repo.fetched" ] || git_in_time -C "$tree" fetch -q origin \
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
}

# The worktrees of a repository share the refs of its clone, so "ready" fetches
# one time for all of them. After a failure here, facts asks again itself.
share_repo() {
  use_repo "$1"
  git_in_time -C "$REPO_CLONE" fetch -q origin 2> /dev/null && : > "$shared/$1.fetched"
  open_heads > "$shared/$1.new" 2> /dev/null \
    && command mv -f "$shared/$1.new" "$shared/$1.heads"
}

facts_of_row() {
  local id slug _
  read -r id slug _ <<< "$1"
  facts "${id%%#*}" "${id##*#}" "$slug" 2>&1
}

ready() {
  local rows=() row

  [ -s "${1:-}" ] || usage

  while read -r row
  do
    rows+=("$row")
  done < <(grep -E '^[A-Za-z0-9._-]+#[0-9]+ ' "$1")

  if [ ${#rows[@]} -gt 0 ]
  then
    shared=$(mktemp -d "$SCRATCH/ready.XXXXXX") || exit 1
    # shellcheck disable=SC2046
    side_by_side share_repo $(printf '%s\n' "${rows[@]%%#*}" | sort -u)
    side_by_side facts_of_row "${rows[@]}"
    command rm -rf "${shared:?}"
  fi

  echo "free: $(free_gib) GiB"
}

# One line for each open pull request: number, branch, head, count, reasons.
# shellcheck disable=SC2016
open_rows() {
  MIN="$REPO_MIN_CHECKS" ask_gh pr list --repo "$REPO_GH" --state open --limit 100 \
    --json number,headRefName,headRefOid,isDraft,mergeable,body,statusCheckRollup \
    --jq "$JQ_WAIT"' .[]
      | (.statusCheckRollup | map(.conclusion // .state // "")) as $ends
      | ($ends | map(select(IN("", "PENDING", "EXPECTED"))) | length) as $run
      | ($ends | map(select(IN("", "PENDING", "EXPECTED", "SUCCESS",
          "SKIPPED", "NEUTRAL") | not)) | length) as $red
      | [(if .isDraft then "draft" else empty end),
         (if .mergeable == "CONFLICTING" then "conflict"
          elif .mergeable != "MERGEABLE" then "mergeable not known"
          else empty end),
         (if $red > 0 then "\($red) red" else empty end),
         (if $run > 0 then "\($run) checks run" else empty end),
         (if ($ends | length) < (env.MIN | tonumber)
          then "checks \($ends | length) of \(env.MIN)" else empty end),
         (.body | wait_first | select(. != "") | "asks to wait: " + .)] as $why
      | [.number, .headRefName, .headRefOid, ($ends | length), ($why | join(", "))]
      | map(tostring) | join(" ")'
}

# Prints the first reason that is not in the answer of GitHub.
other_reason() {
  if [ ! -s "$MSGS/$1.body" ]
  then
    echo "no squash message"
  elif [ -s "$MSGS/$1.waits" ]
  then
    echo "the closer waits for: $(head -1 "$MSGS/$1.waits")"
  else
    runs_fault "$2"
  fi
}

# Prints "+" before a pull request that is ready and "-" before each other one.
look_at() {
  local repo=$1 rows n branch sha total why
  use_repo "$repo"

  if ! rows=$(open_rows)
  then
    echo "- $repo: no answer from GitHub"
    return
  fi

  while read -r n branch sha total why
  do
    [ -n "$n" ] || continue

    # A pull request that is not of the swarm has no message and no package.
    if [ ! -s "$MSGS/$n.body" ] \
      && [ -z "$(python3 -B "$HERE/plan.py" id "$repo" "$branch")" ]
    then
      continue
    fi

    [ -n "$why" ] || why=$(other_reason "$n" "$sha")

    if [ -z "$why" ]
    then
      echo "+ $repo#$n $branch checks=$total"
    else
      echo "- $repo#$n $branch: $why"
    fi
  done <<< "$rows"
}

watch() {
  local deadline=$(( $(date +%s) + ${1:-45} * 60 )) seen ready skipped left pause

  while :
  do
    # shellcheck disable=SC2086
    seen=$(side_by_side look_at $REPOS)
    ready=$(sed -n 's/^+ //p' <<< "$seen")
    skipped=$(grep '^- ' <<< "$seen")
    left=$(( deadline - $(date +%s) ))

    if [ -n "$ready" ] || [ "$left" -le 0 ]
    then
      break
    fi

    pause=${POLL_SECONDS:-90}
    sleep $(( pause < left ? pause : left ))
    load_config
  done

  if [ -n "$ready" ]
  then
    printf 'READY\n%s\n' "$ready"
  else
    echo "none ready at the deadline"
  fi

  [ -z "$skipped" ] || printf 'NOT READY\n%s\n' "$skipped"
  [ -n "$ready" ]
}

ci_of_pull_request() {
  local rows ok run bad="" dead="" end id name steps

  if ! rows=$(ask_gh api "repos/$REPO_GH/commits/$sha/check-runs?per_page=100" \
    --paginate \
    --jq '.check_runs[] | "\(.status) \(.conclusion) \(.id) \(.name)"')
  then
    echo "$repo#$n $branch: no answer from GitHub"
    return
  fi

  ok=$(grep -c '^completed success' <<< "$rows")
  run=$(grep . <<< "$rows" | grep -vc '^completed')

  while read -r _ end id name
  do
    [ -n "$id" ] || continue
    steps=$(ask_gh api "repos/$REPO_GH/actions/jobs/$id" --jq '.steps | length' \
      2> /dev/null)

    if [ "$steps" = 0 ]
    then
      dead="$dead [$name]"
    else
      bad="$bad [$name: $end]"
    fi
  done <<< "$(grep '^completed ' <<< "$rows" | grep -vE '^completed (success|skipped|neutral) ')"

  echo "$repo#$n $branch ${sha:0:8} $merge ok=$ok run=$run" \
    "failed:${bad:- none} not-started:${dead:- none}"
}

ci_of_repo() {
  local repo=$1 n branch sha merge
  use_repo "$repo"

  ask_gh pr list --repo "$REPO_GH" --state open \
    --json number,headRefName,headRefOid,mergeable \
    --jq '.[] | "\(.number) \(.headRefName) \(.headRefOid) \(.mergeable)"' \
    | while read -r n branch sha merge
  do
    ci_of_pull_request
  done
}

ci() {
  local repo

  # shellcheck disable=SC2086
  [ $# -gt 0 ] || set -- $REPOS

  # A wrong name stops the command before the first call.
  for repo in "$@"
  do
    use_repo "$repo"
  done

  side_by_side ci_of_repo "$@"
}

command=${1:-}
[ $# = 0 ] || shift

case "$command" in
  watch | ready | facts | ci) load_config ;;
  *) usage ;;
esac

# "ready" puts here what the pull requests of one repository share.
shared=/dev/null

"$command" "$@"
