#!/bin/bash
# usage: selftest.sh
# Runs each script on a throwaway repository with a stand-in for gh. It writes
# only below a temporary folder, uses no network, and removes the folder.
set -uo pipefail

TESTS=$(cd "$(dirname "$0")" && pwd)
SCRIPTS=$(cd "$TESTS/../scripts" && pwd)

# The trap removes this folder, so each step and the form of the name count.
made=$(mktemp -d "${TMPDIR:-/tmp}/swarm-test.XXXXXX") || exit 1
[ -n "$made" ] && [ -d "$made" ] || exit 1
T=$(cd "$made" && pwd -P) || exit 1
case "$T" in */swarm-test.??????) ;; *) echo "not a test folder: $T"; exit 1 ;; esac
trap 'command rm -rf "$T"' EXIT

RUNS="$T/session/subagents/workflows"
NOTES="$T/notes"
export FAKE_GH="$T/gh" SWARM_CONFIG="$NOTES/swarm.json" POLL_SECONDS=1
export PYTHONDONTWRITEBYTECODE=1
export GIT_CONFIG_GLOBAL="$T/gitconfig" GIT_CONFIG_NOSYSTEM=1
mkdir -p "$T/bin" "$T/gh" "$NOTES/scopes" "$NOTES/operator" "$RUNS/wf_one" \
  "$RUNS/wf_two" "$T/wt"
command cp "$TESTS/fake-gh" "$T/bin/gh"
chmod +x "$T/bin/gh"
export PATH="$T/bin:$PATH"

# Authored commits are signed. "git alt" stands for the identity of tools.
ssh-keygen -q -t ed25519 -N '' -f "$T/key" || exit 1
echo "tester@example.org $(cat "$T/key.pub")" > "$T/signers"
git config --global user.name Tester
git config --global user.email tester@example.org
git config --global init.defaultBranch main
git config --global gpg.format ssh
git config --global user.signingkey "$T/key"
git config --global gpg.ssh.allowedSignersFile "$T/signers"
git config --global commit.gpgsign true
git config --global alias.alt \
  '!git -c user.name=tool -c user.email=tool@example.org -c commit.gpgsign=false'

passed=0
failed=0

# usage: expect <name> <exit code> <pattern> <command ...>
expect() {
  local name=$1 want=$2 pattern=$3 out code
  shift 3
  out=$("$@" 2>&1 < /dev/null)
  code=$?

  if [ "$code" = "$want" ] && grep -qE -- "$pattern" <<< "$out"
  then
    passed=$((passed + 1))
  else
    failed=$((failed + 1))
    printf 'FAIL %s: exit %s, want %s and /%s/\n%s\n' \
      "$name" "$code" "$want" "$pattern" "$out"
  fi
}

run() { local script=$1; shift; "$SCRIPTS/$script" "$@"; }

commit() { # <folder> <file> <text> <message>
  mkdir -p "$(dirname "$1/$2")"
  echo "$3" >> "$1/$2"
  git -C "$1" add -A
  git -C "$1" commit -qm "$4"
}

push() { git -C "$T/wt/$1/api" push -q origin "HEAD:refs/heads/$1"; }
head_of() { git -C "$T/wt/$1/api" rev-parse HEAD; }

SHAPE=$'Adds it.\n\n## Why\n\nA gap.\n\n## What\n\nA file.\n\n## Verification\n\nRead.'

pr() { # <number> <slug> <title> <body> [conclusion]
  python3 - "$T/gh/prs.json" "$@" <<'PY'
import json, os, sys
path, number, slug, title, body = sys.argv[1:6]
end = sys.argv[6] if len(sys.argv) > 6 else 'SUCCESS'
prs = json.load(open(path)) if os.path.exists(path) else {}
prs[number] = {
    'headRefName': slug, 'title': title, 'body': body, 'state': 'OPEN',
    'statusCheckRollup': [{'conclusion': 'SUCCESS', 'status': 'COMPLETED'},
                          {'conclusion': end, 'status': 'COMPLETED'}],
    'runs': [{'id': 1, 'workflow_id': 1, 'event': 'pull_request', 'name': 'CI',
              'status': 'completed', 'conclusion': end.lower()}],
    'check_runs': [
        {'status': 'completed', 'conclusion': 'success', 'id': 11, 'name': 'lint'},
        {'status': 'completed', 'conclusion': 'failure', 'id': 20, 'name': 'unit'},
        {'status': 'completed', 'conclusion': 'cancelled', 'id': 23, 'name': 'e2e'}]}
json.dump(prs, open(path, 'w'))
PY
  mkdir -p "$NOTES/state/msgs/api"
  echo "One paragraph about $2." > "$NOTES/state/msgs/api/$1.body"
}

put() { # <file> <path with dots> <json value>
  python3 - "$@" <<'PY'
import json, sys
path, place, value = sys.argv[1:]
data = json.load(open(path))
*parents, last = place.split('.')
inner = data
for key in parents:
    inner = inner[int(key) if isinstance(inner, list) else key]
inner[last] = json.loads(value)
json.dump(data, open(path, 'w'))
PY
}

# The repository, the configuration and the packages.
git init -q --bare "$T/gh/origin.git"
echo '{}' > "$T/gh/prs.json"
git clone -q "$T/gh/origin.git" "$T/api" 2> /dev/null
commit "$T/api" README.md start "(feat): start"
echo 'target
notes.local' > "$T/api/.gitignore"
commit "$T/api" src/list.txt one "(feat): add the list"
git -C "$T/api" push -q origin main

python3 - "$T" <<'PY'
import json, sys
t = sys.argv[1]
notes = f'{t}/notes'
json.dump({
    'project': 'selftest', 'scratch': f'{t}/scratch', 'worktrees': f'{t}/wt',
    'state': f'{notes}/state', 'ledger': f'{notes}/OPERATOR.md',
    'transcripts': f'{t}/session/subagents/workflows',
    'packages': f'{notes}/packages.json', 'scopes': f'{notes}/scopes',
    'operator_skill': f'{notes}/operator',
    'min_free_gib': 1, 'heavy_slots': 2, 'context': ['A test', 'project.'],
    'repos': {'api': {
        'gh': 'example-org/api', 'clone': f'{t}/api', 'min_checks': 2,
        'push': 'yes', 'merge': 'green', 'word': '"merge when green", a test',
        'ci_wait_minutes': 1, 'gates': 'none', 'heavy': True,
        'level_clone': True, 'pin_worktree': True}}},
    open(f'{notes}/swarm.json', 'w'))
packages = {
    'A1': {'slug': 'one', 'needs': [], 'owns': ['src/one/**'], 'hours': 2},
    'A2': {'slug': 'two', 'needs': ['A1'], 'owns': ['src/two/**'], 'hours': 5},
    'A3': {'slug': 'three', 'needs': [], 'owns': ['src/three/**']},
    'A4': {'slug': 'four', 'needs': ['A2', 'USER:flip'], 'owns': ['src/one/a']},
    'A5': {'slug': 'five', 'needs': ['A1'], 'owns': ['src/five.txt']},
    'P1': {'slug': 'measure', 'needs': [], 'owns': ['none'], 'kind': 'solo'},
    'A12': {'slug': 'twelve', 'needs': [], 'owns': ['src/twelve/**']}}
for name, package in packages.items():
    package['repo'] = 'api'
    open(f'{notes}/scopes/{name}.txt', 'w').write('scope')
json.dump(packages, open(f'{notes}/packages.json', 'w'))
PY
echo "# Operator ledger" > "$NOTES/OPERATOR.md"

# shellcheck source=tests/plan.sh
. "$TESTS/plan.sh"
# shellcheck source=tests/agents.sh
. "$TESTS/agents.sh"
# shellcheck source=tests/merge.sh
. "$TESTS/merge.sh"
# shellcheck source=tests/clear.sh
. "$TESTS/clear.sh"

echo "$passed passed, $failed failed"
[ "$failed" = 0 ]
