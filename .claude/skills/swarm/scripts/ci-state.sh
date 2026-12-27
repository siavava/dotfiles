#!/bin/bash
# usage: ci-state.sh [repo ...]
# For each open pull request: the checks that passed, that run, that failed,
# (or were stopped, with their end), and that GitHub did not start. A job that
# did not start failed with no step.
set -uo pipefail
. "$(dirname "$0")/lib.sh"
load_config

one_repo() {
  local n branch sha merge

  ask_gh pr list --repo "$REPO_GH" --state open \
    --json number,headRefName,headRefOid,mergeable \
    --jq '.[] | "\(.number) \(.headRefName) \(.headRefOid) \(.mergeable)"' \
    | while read -r n branch sha merge
  do
    one_pull_request
  done
}

one_pull_request() {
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

# shellcheck disable=SC2086
[ $# -gt 0 ] || set -- $REPOS

for repo in "$@"
do
  load_config "$repo"
  one_repo
done
