#!/usr/bin/env bash
# Squash-merge pull requests one at a time, each only when every check on its
# head commit has ended green, pinned to that commit. Stops at the first red
# check, conflict or timeout and says why.
#
# usage: REPO=owner/name MIN_CHECKS=<n> MSG_DIR=<dir> merge-train.sh <pr> ...
# MIN_CHECKS is the number of checks a full run shows on that repo, so a PR
# whose checks have not all registered yet is not merged early.
#
# The squash commit is "<title> (#<n>)" over one paragraph. MSG_DIR holds
# <n>.body for each pull request: a short summary of its body as a single
# paragraph, no lists, at most 600 characters. <n>.subject, when present,
# replaces a title too long for a subject line; " (#<n>)" is appended to it.
# A bot's pull request ends its body file with the evilalt co-author line.
set -uo pipefail

repo="${REPO:?set REPO=owner/name}"
min="${MIN_CHECKS:-1}"
wait_s="${WAIT_SECONDS:-2700}"
log_dir="${LOG_DIR:-${TMPDIR:-/tmp}}"
msg_dir="${MSG_DIR:?set MSG_DIR to the folder holding <pr>.body files}"
subject_max=72
body_max=600

# Prints why a pull request's commit message is unfit, or nothing.
message_fault() {
  local n="$1" title="$2" body_file="$msg_dir/$1.body" subject summary

  if [ ! -s "$body_file" ]; then
    echo "no $body_file"
    return
  fi

  subject="$title (#$n)"

  if [ -s "$msg_dir/$n.subject" ]; then
    subject="$(head -1 "$msg_dir/$n.subject") (#$n)"
  fi

  if [ "${#subject}" -gt "$subject_max" ]; then
    echo "subject is ${#subject} characters, over $subject_max: $subject"
    return
  fi

  summary=$(grep -viE '^co-authored-by: evilalt ' "$body_file" | sed '/^$/d')

  if [ "$(echo "$summary" | grep -cE '^[[:space:]]*([-*]|[0-9]+\.) ')" -gt 0 ]; then
    echo "body holds a list"
    return
  fi

  if [ "$(echo "$summary" | wc -l)" -gt 1 ]; then
    echo "body is more than one paragraph line"
    return
  fi

  if [ "${#summary}" -gt "$body_max" ]; then
    echo "body is ${#summary} characters, over $body_max"
  fi
}

state_of() {
  gh pr view "$1" --repo "$repo" \
    --json headRefOid,mergeable,state,title,statusCheckRollup \
    -q '[.headRefOid, .mergeable, .state, .title,
         ([.statusCheckRollup[] | (if (.conclusion // "") != "" then .conclusion
            elif (.status // "") != "" then .status else "NONE" end)]
          | join(","))] | @tsv'
}

for n in "$@"; do
  deadline=$((SECONDS + wait_s))

  while :; do
    IFS=$'\t' read -r sha mergeable state title checks < <(state_of "$n")

    if [ "$state" = "MERGED" ]; then
      echo "#$n already merged"
      continue 2
    fi

    pending=$(echo "$checks" | tr ',' '\n' \
      | grep -cE '^(NONE|PENDING|QUEUED|IN_PROGRESS|WAITING|REQUESTED|EXPECTED)$')
    red=$(echo "$checks" | tr ',' '\n' | grep . \
      | grep -cvE '^(SUCCESS|SKIPPED|NEUTRAL|NONE|PENDING|QUEUED|IN_PROGRESS|WAITING|REQUESTED|EXPECTED)$')
    total=$(echo "$checks" | tr ',' '\n' | grep -c .)

    if [ "$red" -gt 0 ]; then
      echo "#$n STOP: a check is red on ${sha:0:8}: $checks"
      exit 1
    fi

    if [ "$mergeable" = "CONFLICTING" ]; then
      echo "#$n STOP: conflicts with the base"
      exit 2
    fi

    if [ "$pending" -eq 0 ] && [ "$total" -ge "$min" ] \
      && [ "$mergeable" = "MERGEABLE" ]; then
      break
    fi

    if [ $SECONDS -ge $deadline ]; then
      echo "#$n STOP: timed out; checks: $checks; mergeable: $mergeable"
      exit 3
    fi

    command sleep 30
  done

  echo "#$n green on ${sha:0:8}: $checks"

  # Green checks on a head that lacks the base's newest commits say nothing
  # about the merged tree. ALLOW_BEHIND=1 merges anyway.
  base=$(gh pr view "$n" --repo "$repo" --json baseRefName -q .baseRefName)

  # A stacked PR merged into its base branch never reaches main, and a later
  # force-push of that base loses it. BASE=<branch> allows another base.
  if [ "$base" != "${BASE:-main}" ]; then
    echo "#$n STOP: base is $base, not ${BASE:-main}"
    exit 7
  fi
  behind=$(gh api "repos/$repo/compare/$base...$sha" -q .behind_by)

  if [ "${behind:-1}" != "0" ] && [ "${ALLOW_BEHIND:-0}" != "1" ]; then
    echo "#$n STOP: head is $behind commit(s) behind $base; rebase and rerun CI"
    exit 6
  fi

  fault=$(message_fault "$n" "$title")

  if [ -n "$fault" ]; then
    echo "#$n STOP: commit message: $fault"
    exit 5
  fi

  subject="$title (#$n)"

  if [ -s "$msg_dir/$n.subject" ]; then
    subject="$(head -1 "$msg_dir/$n.subject") (#$n)"
  fi

  timeout 120 gh pr merge "$n" --repo "$repo" --squash \
    --match-head-commit "$sha" --subject "$subject" \
    --body-file "$msg_dir/$n.body" \
    > "$log_dir/merge-$n.log" 2>&1
  rc=$?

  merged=$(gh pr view "$n" --repo "$repo" --json state,mergeCommit \
    -q '.state + " " + (.mergeCommit.oid // "")')
  echo "#$n merge exit $rc -> $merged"

  case "$merged" in
    MERGED*) ;;
    *)
      echo "#$n STOP: not merged: $(tail -2 "$log_dir/merge-$n.log")"
      exit 4
      ;;
  esac

  msg=$(gh api "repos/$repo/commits/${merged#MERGED }" -q .commit.message)
  echo "#$n message attribution lines: $(echo "$msg" | grep -ciE 'co-authored-by|generated with')"

  command sleep 8
done

echo "train done"
