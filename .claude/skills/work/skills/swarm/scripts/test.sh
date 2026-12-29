#!/bin/bash
# usage: test.sh
# Runs each script on a throwaway repository with a stand-in for gh. It writes
# only below a temporary folder, uses no network, and removes the folder.
set -uo pipefail

SCRIPTS=$(cd "$(dirname "$0")" && pwd)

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
command cp "$SCRIPTS/fake-gh" "$T/bin/gh"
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

# The configuration, the plan and the run file.
expect config 0 '1 repositories, 0 faults' run config.py check
expect no-config 2 'set SWARM_CONFIG' env -u SWARM_CONFIG "$SCRIPTS/config.py" check
expect unknown-repo 2 'no repository "web"' run pr.sh facts web 1 one

# Each command of several forms prints them when it gets no known form.
expect usage-worktree 2 'worktree.sh make <repo>' run worktree.sh tidy
expect usage-pr 2 'pr.sh ci' run pr.sh merge
expect usage-join 2 'join.sh squash' run join.sh same api
expect usage-land 2 'usage: land.sh' run land.sh api 1

# The files that a new swarm copies: only the scope files are left to write.
command cp "$SCRIPTS/../starter/swarm.json" "$T/starter.json"
put "$T/starter.json" packages \
  "\"$(cd "$SCRIPTS/../starter" && pwd)/packages.json\""
put "$T/starter.json" ledger "\"$NOTES/OPERATOR.md\""
expect starter-config 0 'REPO_GH=example-org/api' \
  env SWARM_CONFIG="$T/starter.json" "$SCRIPTS/config.py" shell
expect starter-packages 1 '^4 packages, 4 faults' \
  env SWARM_CONFIG="$T/starter.json" "$SCRIPTS/plan.py" check

# usage: bad_config <name> <pattern> <path with dots> <json value>
bad_config() {
  command cp "$NOTES/swarm.json" "$T/bad.json"
  put "$T/bad.json" "$3" "$4"
  expect "config-$1" "${5:-2}" "$2" env SWARM_CONFIG="$T/bad.json" "$SCRIPTS/config.py" check
}

bad_config empty-clone 'not an absolute path' repos.api.clone '""'
bad_config dots 'holds ".."' worktrees '"/a/b/x/../.."'
bad_config home 'holds /' worktrees "\"$HOME\""
bad_config above-clone 'holds /' scratch "\"$T\""
bad_config no-checks 'min_checks' repos.api.min_checks 0
bad_config no-word 'own words' repos.api.word '""'
bad_config long-title 'title_max' title_max 90
bad_config state-in-scratch 'a reboot can clear' state "\"$T/scratch/state\"" 1
bad_config transcripts 'no session folder' transcripts \
  '"/no/such/subagents/workflows"' 1
bad_config password 'address with a password' machine \
  '"postgres://me:hidden@localhost/x"' 1

expect plan-check 0 '7 packages, 0 faults' run plan.py check
expect plan-path 0 '^8 h: A1 -> A2 -> A4' run plan.py path
expect plan-next 0 '^READY A1 .*8 h' run plan.py next
expect plan-unknown-id 2 'not in the package file' run plan.py "done" api#1 A9
expect plan-gate-by-merge 2 'not in the package file' run plan.py "done" api#1 USER:flip
expect plan-odd-source 2 'is not <repo#n>' run plan.py "done" web#1 A1
expect plan-solo-source 2 'only a solo package' run plan.py "done" api#1 P1
expect plan-no-words 2 'own words' run plan.py answer USER:flip ' '
expect plan-waits 0 '^A1$' run plan.py waits api two

command cp "$NOTES/packages.json" "$T/good.json"
sed -i.bak 's#src/three/\*\*#src/one/b#; s#\["A1"\]#["A4"]#; s#"measure"#"join-x"#' \
  "$NOTES/packages.json"
expect plan-cycle 1 'circular wait' run plan.py check
expect plan-overlap 1 'A3 can run together and own' run plan.py check
expect plan-join-slug 1 '"join-x" is not a slug' run plan.py check
command mv -f "$T/good.json" "$NOTES/packages.json"

# Worktrees and the run file.
expect slug-guard 1 'is not a slug' run worktree.sh make api:../x
expect worktrees 0 'two/api at .* dirty=0' \
  run worktree.sh make api:one api:two api:three api:twelve api:measure
expect worktree-twice 1 'FAILED one/api' run worktree.sh make api:one
expect run-waits 2 'A2 waits for A1' run make-run.py "$T/run.js" A2
expect run-gate 2 'A4 is not stacked on one' run make-run.py --stacked "$T/run.js" A4
expect run-twice 2 'two times' run make-run.py "$T/run.js" A1 A1:light
expect run-no-brief 2 'no brief with the findings' run make-run.py "$T/run.js" A3:close
expect run-solo-close 2 'only the stage build' run make-run.py "$T/run.js" P1:close
expect run-too-many 2 '2 slots are free' run make-run.py --slots 3 "$T/run.js" A1
expect run-file 0 'run.js: A3 A1, 2 slots' \
  run make-run.py --no-brief "$T/run.js" A3:close A1:light
expect run-plays 0 'template: pass, most heavy agents at one time 2' \
  node "$SCRIPTS/test-template.mjs" "$T/run.js"
expect template-plays 0 'template: pass' \
  node "$SCRIPTS/test-template.mjs" "$SCRIPTS/run-template.js"
expect launched-task-id 2 'starts with wf_' run plan.py launched w1abc "$T/run.js"
expect launched 0 'wf_one: A3 A1, 2 slots' run plan.py launched wf_one "$T/run.js"
expect open 0 'api/one \(A1\): src/one' run plan.py open
expect launched-twice 2 'was launched' run make-run.py "$T/run.js" A1

# A repository that asks: the closer does not push without the user's words.
put "$NOTES/swarm.json" repos.api.push '"ask"'
expect push-asks 0 'no push without the word' run make-run.py "$T/two.js" A12
expect push-word 0 'A12, 1 slots' run make-run.py --word "push it" "$T/two.js" A12
expect push-logged 0 'push allowed for A12. The user: "push it"' cat "$NOTES/OPERATOR.md"
put "$NOTES/swarm.json" repos.api.push '"yes"'

# The agents of two runs. In wf_one the agent of "one" ended, and an agent
# works in "three". Nobody recorded wf_two.
stamp=$(date -u '+%Y-%m-%dT%H:%M:%S.000Z')

started() { printf '{"type":"started","agentId":"%s","label":"%s"}\n' "$1" "$2"; }
result() { printf '{"type":"result","agentId":"%s"}\n' "$1"; }

brief() { # <first words> <slug>
  printf '{"type":"user","timestamp":"%s","message":{"content":"%s in %s"}}\n' \
    "$stamp" "$1" "$T/wt/$2/api/"
}

age() { touch -t "$(date -v-31M +%Y%m%d%H%M)" "$RUNS/$1"/*; }

{ started a "close A1"; started b "build A3"; result a; } > "$RUNS/wf_one/journal.jsonl"
brief "Close with findings" one > "$RUNS/wf_one/agent-a.jsonl"
{
  brief Build three
  printf '{"type":"assistant","timestamp":"%s","message":{"content":[%s]}}\n' \
    "$stamp" '{"type":"tool_use","input":{"command":"make test"}}'
  echo '{"type":"assis'
} > "$RUNS/wf_one/agent-b.jsonl"
expect agents-now 0 'build A3 .*make test' run agents.py now
expect agents-said 0 'RUN make test' run agents.py said A3 3
expect agent-on 0 'build A3' run agents.py on three
expect agent-off 1 'no agent works' run agents.py on one
expect run-at-work 2 'an agent has this worktree' run make-run.py "$T/two.js" A3:build

# A run that nobody recorded still counts, also when it is silent.
started c "close A12" > "$RUNS/wf_two/journal.jsonl"
brief "Close other findings" twelve > "$RUNS/wf_two/agent-c.jsonl"
expect agent-not-listed 0 'close A12' run agents.py on twelve
age wf_two
expect agent-silent 2 'not known: close A12' run agents.py on twelve
touch "$RUNS/wf_two/agent-c.jsonl"

# The slots of wf_one: one agent works, so it holds one of two.
expect slots-held 2 'held: wf_one 1' run make-run.py --slots 2 "$T/two.js" A1:review

# The brief of A1 is never that of A12, and a brief that continues has no
# findings.
expect prompt-id 0 'A1-close.txt' run agents.py prompt A1 close
expect prompt-text 0 'Close with findings' cat "$NOTES/state/prompts/A1-close.txt"
expect prompt-none 1 'no brief of the stage close for A3' run agents.py prompt A3 close
{ started a "close A1"; started d "close A1"; result a; result d; started b "build A3"; } \
  > "$RUNS/wf_one/journal.jsonl"
brief "Continue the close" one > "$RUNS/wf_one/agent-d.jsonl"
expect run-saves-brief 0 'A1, 1 slots' run make-run.py "$T/two.js" A1:close
expect run-has-brief 0 'prompts/A1-close.txt' cat "$T/two.js"
expect prompt-kept 0 'Close with findings' cat "$NOTES/state/prompts/A1-close.txt"

# An end is a fact that the operator states, for one agent or a stopped run.
expect ended-refuses 1 'No result yet: build A3' run agents.py ended wf_one
expect ended-too-early 2 'wrote an event in the last minute' \
  run agents.py ended wf_one --agent "build A3"
echo wf_gone >> "$NOTES/state/runs.txt"
expect agent-not-known 2 'no transcripts of wf_gone' run agents.py on one
expect gone-refuses 2 'add --stopped' run agents.py ended wf_gone
expect gone-stopped 0 'off the list' run agents.py ended wf_gone --stopped
started z "build P1" >> "$RUNS/wf_one/journal.jsonl"
expect agent-no-file 2 'with no transcript' run agents.py on one
age wf_one
expect agent-shown-silent 0 'build A3 .*silent 31 min' run agents.py now
expect ended-one 0 'stays on the list. No result yet: build P1' \
  run agents.py ended wf_one --agent "build A3"
expect ended-frees 1 'no agent works in three' \
  bash -c "touch '$RUNS/wf_one/agent-b.jsonl'; echo '{\"type\":\"failed\",\"agentId\":\"z\"}' \
    >> '$RUNS/wf_one/journal.jsonl'; '$SCRIPTS/agents.py' on three"
expect run-ended 0 'wf_one is off the list' run agents.py ended wf_one

# A solo package has a record of its own.
put "$NOTES/state/state.json" launched.P1 '"wf_one"'
expect solo-audit 1 'P1: its run wf_one ended' run plan.py audit
expect solo-done 0 '' run plan.py "done" solo:wf_one P1
expect solo-clear 0 'removed the branch measure' \
  run worktree.sh clear api measure solo "$(head_of measure)"

# The merge check, the merge, joined trees and stacks.
MSG="$NOTES/state/msgs/api"

# usage: facts <name> <exit code> <pattern> [option]
facts() { expect "$1" "$2" "$3" run pr.sh facts ${4:+"$4"} api 1 one; }

commit "$T/wt/one/api" src/one/a.txt a "(feat): add one"
echo 1 > "$T/wt/one/api/src/one/made.lock"
git -C "$T/wt/one/api" add -A
git -C "$T/wt/one/api" alt commit -qm "(chore): refresh the lock file"
push one

# Texts that ask to wait, in the first paragraph and lower.
while IFS= read -r text
do
  pr 1 one "(feat): add one" "$text"$'\n\n'"$SHAPE"
  facts "hold: $text" 1 'body asks to wait'
done <<'TEXTS'
Do **not** merge this yet.
Don’t merge this.
Merge it with the umbrella push.
This must wait for #12.
Hold until the user agrees.
Blocked by #4
TEXTS

expect hold-lands-not 1 'STOP' run land.sh api 1 one "$(head_of one)" note
expect hold-watch 1 'api#1 one: asks to wait: Blocked by' run pr.sh watch 0
rows_text="$SHAPE"$'\n\nConflicting rows cannot be merged by the old code.'
pr 1 one "(feat): add one" "$rows_text"
facts lower-text 3 '\?\? can be a request to wait: Conflicting rows'
expect lower-text-watch 0 '^api#1 one checks=2' run pr.sh watch 0
expect lower-text-lands-not 1 'did not pass' run land.sh api 1 one "$(head_of one)" note

# Faults of the pull request.
pr 1 one "(feat): add one" "$SHAPE" FAILURE
facts red 1 'a check is red'
expect red-watch 1 'api#1 one: 1 red' run pr.sh watch 0
expect ci-state 0 'ok=1 run=0 failed: \[e2e: cancelled\] not-started: \[unit\]' \
  run pr.sh ci
pr 1 one "Added one" "$SHAPE"
facts title 1 'not in the commit style'
pr 1 one "(feat): add one" "The owner asked for this."
facts narration 1 'tells who asked: The owner asked'
facts section 1 'no section Verification'
pr 1 one "(feat): add one" "$SHAPE"
put "$T/gh/prs.json" 1.labels '[{"name":"do-not-merge"}]'
facts label 1 'a label asks to wait'
pr 1 one "(feat): add one" "$SHAPE"
put "$T/gh/prs.json" 1.runs '[{"id":2,"workflow_id":1,"event":"pull_request",
  "name":"CI","status":"in_progress","conclusion":null}]'
facts hidden-job 1 'a workflow run did not end: CI'
expect hidden-job-watch 1 'did not end: CI' run pr.sh watch 0
pr 1 one "(feat): add one" "$SHAPE"
put "$T/gh/prs.json" 1.statusCheckRollup '[{"conclusion":"SUCCESS"}]'
facts few-checks 1 '1 checks, and a full list has 2'
expect few-checks-watch 1 'checks 1 of 2' run pr.sh watch 0
pr 1 one "(feat): add one" "$SHAPE"
echo "the new server" > "$MSG/1.waits"
facts closer-waits 1 'the closer waits for: the new server'
expect closer-waits-watch 1 'the closer waits for' run pr.sh watch 0
command rm -f "$MSG/1.waits"
echo "(feat): one (#1)" > "$MSG/1.subject"
facts subject-number 1 'holds the number'
command rm -f "$MSG/1.subject"
printf -- '- a\n- b\n' > "$MSG/1.body"
facts message-list 1 'not one paragraph'
command rm -f "$MSG/1.body"
expect no-message-watch 1 'no squash message' run pr.sh watch 0
pr 1 one "(feat): add one" "$SHAPE"

# Faults of the branch.
old=$(head_of one)
commit "$T/wt/one/api" src/one/late.txt b "(fix): a fix in progress"
facts fix-in-progress 1 'a fix can be in progress'
push one
expect head-moved 1 'not the one that you read' run land.sh api 1 one "$old" note
expect short-hash 1 'full hash' run land.sh api 1 one "${old:0:8}" note
git -C "$T/wt/one/api" -c commit.gpgsign=false commit -q --allow-empty -m "(fix): x"
push one
facts unsigned 1 'authored commits with no good signature'
git -C "$T/wt/one/api" reset -q --hard HEAD^
git -C "$T/wt/one/api" push -qf origin HEAD:refs/heads/one
facts good 0 "head=$(head_of one)"
expect watch 0 '^api#1 one checks=2' run pr.sh watch 0
run pr.sh watch 0 > "$T/watch.txt"
expect ready 0 '== api#1 one' run pr.sh ready "$T/watch.txt"

# A local proof names each job that GitHub did not start.
pr 1 one "(feat): add one" "$SHAPE" FAILURE
put "$T/gh/prs.json" 1.check_runs \
  '[{"status":"completed","conclusion":"failure","id":20,"name":"unit"}]'
facts local-no-comment 1 'no comment LOCAL VERIFIED' --local
comment="LOCAL VERIFIED $(head_of one)\\n- \`unit\`: exit 0\\nRESULT: ALL PASS"
put "$T/gh/prs.json" 1.comments "[{\"user\":{\"login\":\"other\"},\"body\":\"$comment\"}]"
facts local-other-account 1 'no comment LOCAL VERIFIED' --local
put "$T/gh/prs.json" 1.comments "[{\"user\":{\"login\":\"tester\"},\"body\":\"$comment\"}]"
facts local-proof 0 'local proof: 1 jobs' --local
expect local-needs-word 1 'needs the word' \
  run land.sh --local api 1 one "$(head_of one)" note
put "$T/gh/prs.json" 1.check_runs \
  '[{"status":"completed","conclusion":"failure","id":23,"name":"unit"}]'
facts local-ran 1 'unit ran and ended with failure' --local
pr 1 one "(feat): add one" "$rows_text"

# A call that hangs ends at its limit.
command mv -f "$T/bin/gh" "$T/bin/gh.real"
printf '#!/bin/bash\nexec sleep 40\n' > "$T/bin/gh"
chmod +x "$T/bin/gh"
begin=$(date +%s)
expect gh-hangs 1 'api: no answer from GitHub' \
  env GH_SECONDS=1 "$SCRIPTS/pr.sh" watch 0
expect gh-hangs-short 0 '^[0-9]$' echo $(( $(date +%s) - begin ))
command mv -f "$T/bin/gh.real" "$T/bin/gh"

# A branch stacked on "one", and two that stand beside it.
expect stack 0 'five/api at' run worktree.sh make api:five:one
expect stack-run 0 'A5, 1 slots' run make-run.py --stacked "$T/two.js" A5
expect stack-below 0 '"below": "one"' cat "$T/two.js"
commit "$T/wt/five/api" src/five.txt 5 "(feat): add five"
push five
pr 5 five "(feat): add five" "$SHAPE"
expect stack-waits 1 'the package waits for: A1' run pr.sh facts api 5 five
expect stack-commits 1 'holds commits of the open api#1' run pr.sh facts api 5 five

# "ready" keeps the order of the file and asks one time for what the pull
# requests of a repository share.
printf 'READY\napi#5 five checks=2\napi#1 one checks=2\n' > "$T/watch.txt"
: > "$T/gh/calls"
expect ready-order 0 '== api#5 five.*== api#1 one.*free: ' \
  bash -c "'$SCRIPTS/pr.sh' ready '$T/watch.txt' | tr '\n' ' '"
expect ready-shares 0 '^1$' grep -c '^pr list' "$T/gh/calls"
expect ready-repeats 0 '!! the package waits for: A1' run pr.sh ready "$T/watch.txt"
expect ci-unknown-repo 2 'no repository "web"' run pr.sh ci api web
expect stack-lands-not 1 'STOP' run land.sh api 5 five "$(head_of five)" note
commit "$T/wt/two/api" src/two/a.txt a "(feat): add two"
push two
commit "$T/wt/twelve/api" src/twelve/a.txt a "(feat): add twelve"
push twelve

# Main moves before the squash of "one".
commit "$T/api" src/main.txt m "(feat): add a file on main"
git -C "$T/api" push -q origin main

# The combined tree: each branch passes alone, and the two fail together.
join() { expect "$1" "$2" "$3" run join.sh prove api "${@:4}"; }
join join-needs-name 1 "'two' is not a name join-" two three one
join join-one-branch 1 'two branches or more' join-x one -- true
join join-text 0 'not a proof' join-x one two
join join-fails 1 'FAILED on the combined tree' join-x one two -- \
  bash -c '! { [ -e src/one ] && [ -e src/two ]; }'
join join-proven 0 'PROVEN tree' join-x one two -- test -e src/main.txt
join join-holds-more 1 'also holds two' join-x one twelve -- true

# The merge. The word of the user and the exact head are required.
put "$NOTES/swarm.json" repos.api.merge '"ask"'
expect land-asks 1 'needs the word of the user' \
  run land.sh --not-a-wait text api 1 one "$(head_of one)" "adds one"
expect land-wrong-id 1 'a package id is wrong' \
  run land.sh api 1 one "$(head_of one)" "adds one" USER:flip
expect land 0 'READY A2' run land.sh --word "merge it" \
  --not-a-wait "it is about rows" api 1 one "$(head_of one)" "adds one"
put "$NOTES/swarm.json" repos.api.merge '"green"'
expect land-ledger 0 \
  'merged api#1 .*\[A1\] adds one. Worktree removed The user: "merge it"' \
  cat "$NOTES/OPERATOR.md"
expect worktree-gone 1 '' test -e "$T/wt/one"
expect branch-gone 1 '' git -C "$T/api" rev-parse -q --verify refs/heads/one
expect clone-level 0 'add one \(#1\)' git -C "$T/api" log -1 --format=%s
expect join-differs 1 'NOT the proven tree' run join.sh same api join-x

# The stacked branch joins the squash, also after another commit on main.
kept=$(git -C "$T/api" rev-parse refs/keep/one)
squash=$(git -C "$T/api" rev-parse origin/main)
expect squash-wrong 1 'STOP: the squash is not' \
  run join.sh squash api five "$kept" "$squash^"
started e "close A5" >> "$RUNS/wf_two/journal.jsonl"
brief Close five > "$RUNS/wf_two/agent-e.jsonl"
expect squash-agent 1 'STOP: an agent works in five' \
  run join.sh squash api five "$kept" "$squash"
result e >> "$RUNS/wf_two/journal.jsonl"
expect join-squash 0 'joined at' run join.sh squash api five "$kept" "$squash"
changed=$(git -C "$T/wt/five/api" diff --name-only origin/main HEAD | tr '\n' ' ')
expect squash-diff 0 '^src/five.txt $' echo "$changed"
push five
expect stack-free 0 '== api#5 five' run pr.sh facts api 5 five

# A second merge gives the proven tree. The clone stands on another branch.
git -C "$T/api" checkout -q -b mine HEAD^
mine=$(git -C "$T/api" rev-parse mine)
pr 2 two "(feat): add two" "$SHAPE"
expect proof-note 0 'base branch moved after api-join-x.proof' run pr.sh facts api 2 two
expect land-behind 0 'the clone is on mine' \
  run land.sh api 2 two "$(head_of two)" "adds two"
expect branch-kept 0 "$mine" git -C "$T/api" rev-parse mine
git -C "$T/api" checkout -q main
expect join-same 0 'same tree' run join.sh same api join-x

# The cleanup, the audit, a lost state and the gates.
list="$NOTES/state/later.txt"

# An agent still works in "twelve", so its worktree stays until it ends. The
# first call stopped after the merge, and --after does the rest one time.
pr 12 twelve "(feat): add twelve" "$SHAPE"$'\n\nHolds A3 also.'
twelve=$(head_of twelve)
gh pr merge 12 --match-head-commit "$twelve" --subject "(feat): add twelve (#12)" \
  --body-file "$NOTES/state/msgs/api/12.body"
expect land-again 1 'state MERGED' run land.sh api 12 twelve "$twelve" note
expect land-after 0 'merged as' run land.sh --after api 12 twelve "$twelve" note
expect land-after-twice 0 'already has the merge' \
  run land.sh --after api 12 twelve "$twelve" note
expect worktree-stays 0 '' test -e "$T/wt/twelve/api/.git"
expect audit 1 'A3: named in the merged api#12' run plan.py audit

later() { expect "$1" 0 "$2" run worktree.sh later; }
later later-waits 'an agent works there'
result c >> "$RUNS/wf_two/journal.jsonl"
touch "$T/wt/twelve/api/left.txt"
later later-dirty 'files are not committed'
command rm -f "$T/wt/twelve/api/left.txt"
echo mine > "$T/wt/twelve/api/notes.local"
later later-ignored 'git ignores notes.local'
command rm -f "$T/wt/twelve/api/notes.local"
mkdir -p "$T/wt/twelve/shots"
later later-shots 'also holds: shots'
command rmdir "$T/wt/twelve/shots"
commit "$T/wt/twelve/api" src/twelve/late.txt b "(fix): a commit that is not merged"
later later-unmerged 'holds a commit that is not in'
git -C "$T/wt/twelve/api" checkout -q --detach "$twelve"
later later-detached 'not on the branch'
git -C "$T/wt/twelve/api" checkout -q twelve
git -C "$T/wt/twelve/api" reset -q --hard "$twelve"
mkdir -p "$T/wt/twelve/api/target"
echo big > "$T/wt/twelve/api/target/out"
later later-clears 'cleared api twelve'
expect later-empty 1 '' test -s "$list"

# A branch with no worktree has the same check.
git -C "$T/api" branch loose "$(head_of five)"
expect loose-branch 1 'holds a commit that is not in' \
  run worktree.sh clear api loose 1 "$twelve"

# The build output goes first, and the rest stays for one day.
expect trash-build 1 '' test -e "$(echo "$T"/wt/.trash/twelve-12-*)/build"
expect trash-stays 0 '' test -e "$(echo "$T"/wt/.trash/twelve-12-*)/worktree"
mkdir -p "$T/wt/.trash/foreign"
expect trash-empty 0 'trash: 0 folders kept' run worktree.sh trash 0
expect trash-foreign 0 '^foreign$' ls "$T/wt/.trash"
expect join-clear 0 'removed the branch join-x' \
  run worktree.sh clear api join-x join "$(head_of join-x)"

# The words of the user open a gate.
expect gate-waits 0 'near .*A4 .*USER:flip' run plan.py next
expect gate-answer 0 '' run plan.py answer USER:flip "yes, flip it"
expect gate-open 0 'READY A4' run plan.py next

# A lost state stops each command until the ledger gives it back.
command cp "$NOTES/state/state.json" "$T/state.json"
command rm -f "$NOTES/state/state.json"
expect lost-state 2 'is lost, and the ledger holds merges' run plan.py next
expect lost-state-run 2 'is lost' run make-run.py "$T/two.js" A4
expect restore 0 'A1 A12 A2 P1 USER:flip' run plan.py restore
expect restored 0 'READY A4' run plan.py next
expect restore-twice 2 'Nothing was changed' run plan.py restore

echo "$passed passed, $failed failed"
[ "$failed" = 0 ]
