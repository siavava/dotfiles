# shellcheck shell=bash disable=SC2016,SC2034,SC2154
# Shared functions. Each script sources this file. The values come from the
# configuration file that SWARM_CONFIG names (see config.py).
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)

# No call may wait for an answer of a person.
export GIT_TERMINAL_PROMPT=0 GH_PROMPT_DISABLED=1

# Loads the general values and, with a name, the values of one repository.
load_config() {
  local values
  values=$(python3 -B "$HERE/config.py" shell "${1:-}") || exit 2
  eval "$values"
  export HOLD_RE
  MSGS="$STATE/msgs/${1:-}"
  mkdir -p "$SCRATCH" "$STATE" "$WORKTREES" "$MSGS"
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
