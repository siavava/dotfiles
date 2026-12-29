# shellcheck shell=bash disable=SC2016,SC2034,SC2154
# Shared functions. Each script sources this file. config.py gives the values.
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)

# No call may wait for an answer of a person.
export GIT_TERMINAL_PROMPT=0 GH_PROMPT_DISABLED=1

# Prints the usage of the script, which is its first comment lines, and stops.
usage() {
  sed -n '2,${/^# usage:/p;/^#        [a-z]/p;/^#$/q;}' "$0"
  exit 2
}

# Reads the configuration one time. use_repo then selects a repository.
load_config() {
  local values
  values=$(python3 -B "$HERE/config.py" shell) || exit 2
  eval "$values"
  export HOLD_RE
  mkdir -p "$SCRATCH" "$STATE" "$WORKTREES"
}

# Sets the REPO_ values and the folder of the squash messages.
use_repo() {
  repo_values "$1" \
    || { echo "config: no repository \"$1\" in the configuration" >&2; exit 2; }
  MSGS="$STATE/msgs/$1"
  mkdir -p "$MSGS"
}

# usage: side_by_side <function> <item> ...
# Calls the function for each item at the same time, each in its own subshell.
# Prints the outputs in the order of the items.
side_by_side() {
  local work=$1 folder item pid pids="" code=0 count=0
  shift
  folder=$(mktemp -d "$SCRATCH/side.XXXXXX") || return 1

  for item in "$@"
  do
    count=$((count + 1))
    "$work" "$item" > "$folder/$count" < /dev/null &
    pids="$pids $!"
  done

  for pid in $pids
  do
    wait "$pid" || code=1
  done

  for (( item = 1; item <= count; item++ ))
  do
    cat "$folder/$item"
  done

  command rm -rf "${folder:?}"
  return "$code"
}

# GitHub and git with a limit of time: 60 seconds for a question, and 120 for
# a fetch or a merge commit, which can also wait for a signature.
ask_gh() {
  timeout -k 5 "${GH_SECONDS:-60}" gh "$@" < /dev/null
}

git_in_time() {
  timeout -k 5 "${GIT_SECONDS:-120}" git "$@" < /dev/null
}

# A slug is a part of a path that a script moves, so its form is strict.
check_slug() {
  case "$1" in
    "" | .* | -* | *[!A-Za-z0-9._-]*)
      echo "STOP: '$1' is not a slug"
      exit 2
      ;;
  esac
}

free_gib() {
  command df -g "$DISK_PATH" | tail -1 | awk '{print $4}'
}

# Functions for a jq filter that reads a pull request body. A request to wait
# belongs in the first paragraph, so a match there is a stop. A match lower in
# the body can be normal text, and a person reads it.
JQ_WAIT='
  def plain: (. // "") | gsub("[*_`\r]"; "") | gsub("\u2019"; "\u0027");
  def blocks: plain | split("\n\n")
    | map(select(test("^\\s*(#[^\n]*)?\\s*$") | not));
  def asks: map(select(test(env.HOLD_RE; "i"))) | first // "" | .[0:160];
  def wait_first: [blocks | first // "" | gsub("\n"; " ")] | asks;
  def wait_lower: blocks[1:] | map(split("\n")) | add // [] | asks;'

# Prints why the workflow runs on a head do not allow a merge, or nothing. The
# list of checks does not show a job that still waits for another job, so all
# listed checks can be green before the last jobs start.
runs_fault() {
  local rows bad

  rows=$(ask_gh api "repos/$REPO_GH/actions/runs?head_sha=$1&per_page=100" \
    --jq '.workflow_runs
      | [group_by([.workflow_id, .event])[] | max_by(.id).id] as $last
      | .[] | "\(.status) \(.conclusion) \(.id as $id | $last | index($id) != null) \(.name)"') \
    || { echo "no answer about the workflow runs"; return; }

  bad=$(grep . <<< "$rows" | grep -v '^completed ' | cut -d' ' -f4-)
  [ -z "$bad" ] || { echo "a workflow run did not end: $(tr '\n' ' ' <<< "$bad")"; return; }

  bad=$(grep ' true ' <<< "$rows" \
    | grep -vE '^completed (success|skipped|neutral) ' | cut -d' ' -f4-)
  [ -z "$bad" ] || echo "a workflow run is red: $(tr '\n' ' ' <<< "$bad")"
}

# Adds one line to the ledger, with the UTC time of this machine.
log_line() {
  echo "- $(date -u '+%Y-%m-%d %H:%M') $*" >> "$LEDGER"
}
