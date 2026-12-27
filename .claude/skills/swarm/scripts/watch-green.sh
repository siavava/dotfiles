#!/bin/bash
# usage: watch-green.sh [minutes]
# Waits until a pull request can go to the merge check, prints each one as
# "repo#number branch checks=N" and ends with 0. Ends with 1 after the
# deadline (45 minutes by default). In both cases it also prints each other
# open pull request of the swarm with the reason why it is not ready.
set -uo pipefail
. "$(dirname "$0")/lib.sh"
load_config

deadline=$(( $(date +%s) + ${1:-45} * 60 ))

# One line for each open pull request: number, branch, head, count, reasons.
# shellcheck disable=SC2016
rows_of() {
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

look_at() {
  local repo=$1 rows n branch sha total why
  load_config "$repo"

  if ! rows=$(rows_of)
  then
    skipped="$skipped- $repo: no answer from GitHub"$'\n'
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
      ready="$ready$repo#$n $branch checks=$total"$'\n'
    else
      skipped="$skipped- $repo#$n $branch: $why"$'\n'
    fi
  done <<< "$rows"
}

while :
do
  ready=""
  skipped=""

  for name in $REPOS
  do
    look_at "$name"
  done

  left=$(( deadline - $(date +%s) ))

  if [ -n "$ready" ] || [ "$left" -le 0 ]
  then
    break
  fi

  pause=${POLL_SECONDS:-90}
  sleep $(( pause < left ? pause : left ))
done

printf '%s\n%s' "$([ -n "$ready" ] && echo READY || echo 'none ready at the deadline')" "$ready"
[ -z "$skipped" ] || printf 'NOT READY\n%s' "$skipped"
[ -n "$ready" ]
