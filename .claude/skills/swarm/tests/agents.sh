# shellcheck shell=bash disable=SC2154
# Part of selftest.sh: the agents of two runs. In wf_one the agent of "one"
# ended, and an agent works in "three". Nobody recorded wf_two.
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
  run clear-slug.sh api measure solo "$(head_of measure)"
