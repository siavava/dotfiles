#!/usr/bin/env bash
# Check a sub-session's branch before it lands. Prints one line per check,
# "ok", "WARN" or "FAIL", and exits 1 if any check fails.
#
# usage: check-branch.sh <worktree> [--base <ref>] [--pr <n> --repo <owner/name>]
#
# Checks: the branch name, the base is an ancestor, each commit's signature,
# identity and subject, attribution and em-dashes in messages, the width of
# added lines, and processes that name the worktree. With --pr: the title,
# the head branch and the body.
set -uo pipefail

wt="${1:?worktree path}"
shift
base="origin/main"
pr=""
repo=""

while [ $# -gt 0 ]; do
  case "$1" in
    --base) base="$2"; shift 2 ;;
    --pr) pr="$2"; shift 2 ;;
    --repo) repo="$2"; shift 2 ;;
    *) echo "unknown option $1" >&2; exit 2 ;;
  esac
done

cd "$wt" || exit 2
bad=0

ok() { echo "ok    $1"; }
warn() { echo "WARN  $1"; }
fail() { echo "FAIL  $1"; bad=1; }

branch=$(git rev-parse --abbrev-ref HEAD)
case "$branch" in
  claude/*) fail "branch '$branch' has the claude/ prefix" ;;
  *) ok "branch $branch" ;;
esac

if git merge-base --is-ancestor "$base" HEAD; then
  ok "$base is an ancestor"
else
  fail "$base is not an ancestor of HEAD"
fi

count=$(git rev-list --count "$base..HEAD")
if [ "$count" -eq 0 ]; then
  fail "no commits over $base"
fi

unsigned=$(git log --format='%h %G? %an %s' "$base..HEAD" \
  | awk '$2 != "G" && $3 != "evilalt"')
signed_bot=$(git log --format='%h %G? %an %s' "$base..HEAD" \
  | awk '$2 == "G" && $3 == "evilalt"')
if [ -n "$unsigned" ]; then
  fail "authored commits without a good signature:"
  echo "$unsigned" | sed 's/^/        /'
elif [ -n "$signed_bot" ]; then
  fail "evilalt commits that are signed:"
  echo "$signed_bot" | sed 's/^/        /'
else
  ok "$count commits, authored ones signed"
fi

subjects=$(git log --format='%h %s' "$base..HEAD" \
  | grep -vE '^[0-9a-f]+ \([a-z]+\): [^A-Z]' || true)
if [ -n "$subjects" ]; then
  fail "subjects not in the form '(type): lowercase clause':"
  echo "$subjects" | sed 's/^/        /'
else
  ok "commit subjects"
fi

messages=$(git log --format=%B "$base..HEAD")
if echo "$messages" | grep -qiE 'co-authored-by: claude|generated with'; then
  fail "attribution in a commit message"
elif echo "$messages" | grep -q '—'; then
  fail "em-dash in a commit message"
else
  ok "commit messages"
fi

skip='(^|/)(__snapshots__/|.*\.lock$|.*lock\.json$|.*\.cloc$|.*\.svg$|.*\.snap$)'
wide=$(git diff --unified=0 "$base...HEAD" \
  | awk -v skip="$skip" '
      /^\+\+\+ / { file = substr($0, 7); next }
      /^\+/ && file !~ skip {
        n = length($0) - 1
        if (n > 100) { print n "\t" file }
      }')
over130=$(echo "$wide" | awk -F'\t' '$1 > 130' | grep -c . || true)
over100=$(echo "$wide" | grep -c . || true)
if [ "$over130" -gt 0 ]; then
  fail "$over130 added lines over 130 columns:"
  echo "$wide" | awk -F'\t' '$1 > 130' | sort -u | head -5 | sed 's/^/        /'
elif [ "$over100" -gt 0 ]; then
  warn "$over100 added lines over 100 columns:"
  echo "$wide" | sort -u | head -5 | sed 's/^/        /'
else
  ok "width of added lines"
fi

left=$(ps -eo pid,command | grep -F "$wt" | grep -v -e grep -e check-branch \
  | head -5)
if [ -n "$left" ]; then
  fail "processes that name the worktree:"
  echo "$left" | cut -c1-160 | sed 's/^/        /'
else
  ok "no process names the worktree"
fi

if [ -n "$pr" ]; then
  json=$(gh pr view "$pr" ${repo:+--repo "$repo"} \
    --json title,headRefName,body 2>/dev/null) || json=""

  if [ -z "$json" ]; then
    fail "cannot read PR $pr"
  else
    title=$(echo "$json" | jq -r .title)
    head=$(echo "$json" | jq -r .headRefName)
    body=$(echo "$json" | jq -r .body)

    if [ "${#title}" -gt 60 ]; then
      fail "PR title has ${#title} characters (60 at most)"
    else
      ok "PR title, ${#title} characters"
    fi

    case "$head" in
      claude/*) fail "PR head '$head' has the claude/ prefix" ;;
      *) ok "PR head $head" ;;
    esac

    told='the owner asked|the user wanted|a follow-up from|per the brief'
    told="$told|the brief|approved|turned it down|generated with|co-authored-by"
    hits=$(echo "$body" | grep -ioE "$told" | sort -u | tr '\n' ',' || true)
    if [ -n "$hits" ]; then
      fail "PR body has: ${hits%,}"
    else
      ok "PR body wording"
    fi

    for part in '## Why' '## What' '## Verification' '<summary>Files</summary>'; do
      echo "$body" | grep -qF "$part" || fail "PR body lacks $part"
    done
  fi
fi

exit "$bad"
