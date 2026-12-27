# shellcheck shell=bash disable=SC2154
# Part of selftest.sh: the merge check, the merge, joined trees and stacks.
MSG="$NOTES/state/msgs/api"

# usage: facts <name> <exit code> <pattern> [option]
facts() { expect "$1" "$2" "$3" run pr-facts.sh ${4:+"$4"} api 1 one; }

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
expect hold-watch 1 'api#1 one: asks to wait: Blocked by' run watch-green.sh 0
rows_text="$SHAPE"$'\n\nConflicting rows cannot be merged by the old code.'
pr 1 one "(feat): add one" "$rows_text"
facts lower-text 3 '\?\? can be a request to wait: Conflicting rows'
expect lower-text-watch 0 '^api#1 one checks=2' run watch-green.sh 0
expect lower-text-lands-not 1 'did not pass' run land.sh api 1 one "$(head_of one)" note

# Faults of the pull request.
pr 1 one "(feat): add one" "$SHAPE" FAILURE
facts red 1 'a check is red'
expect red-watch 1 'api#1 one: 1 red' run watch-green.sh 0
expect ci-state 0 'ok=1 run=0 failed: \[e2e: cancelled\] not-started: \[unit\]' \
  run ci-state.sh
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
expect hidden-job-watch 1 'did not end: CI' run watch-green.sh 0
pr 1 one "(feat): add one" "$SHAPE"
put "$T/gh/prs.json" 1.statusCheckRollup '[{"conclusion":"SUCCESS"}]'
facts few-checks 1 '1 checks, and a full list has 2'
expect few-checks-watch 1 'checks 1 of 2' run watch-green.sh 0
pr 1 one "(feat): add one" "$SHAPE"
echo "the new server" > "$MSG/1.waits"
facts closer-waits 1 'the closer waits for: the new server'
expect closer-waits-watch 1 'the closer waits for' run watch-green.sh 0
command rm -f "$MSG/1.waits"
echo "(feat): one (#1)" > "$MSG/1.subject"
facts subject-number 1 'holds the number'
command rm -f "$MSG/1.subject"
printf -- '- a\n- b\n' > "$MSG/1.body"
facts message-list 1 'not one paragraph'
command rm -f "$MSG/1.body"
expect no-message-watch 1 'no squash message' run watch-green.sh 0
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
expect watch 0 '^api#1 one checks=2' run watch-green.sh 0
run watch-green.sh 0 > "$T/watch.txt"
expect ready 0 '== api#1 one' run ready.sh "$T/watch.txt"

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
  env GH_SECONDS=1 "$SCRIPTS/watch-green.sh" 0
expect gh-hangs-short 0 '^[0-9]$' echo $(( $(date +%s) - begin ))
command mv -f "$T/bin/gh.real" "$T/bin/gh"

# A branch stacked on "one", and two that stand beside it.
expect stack 0 'five/api at' run make-worktrees.sh api:five:one
expect stack-run 0 'A5, 1 slots' run make-run.py --stacked "$T/two.js" A5
expect stack-below 0 '"below": "one"' cat "$T/two.js"
commit "$T/wt/five/api" src/five.txt 5 "(feat): add five"
push five
pr 5 five "(feat): add five" "$SHAPE"
expect stack-waits 1 'the package waits for: A1' run pr-facts.sh api 5 five
expect stack-commits 1 'holds commits of the open api#1' run pr-facts.sh api 5 five
expect stack-lands-not 1 'STOP' run land.sh api 5 five "$(head_of five)" note
commit "$T/wt/two/api" src/two/a.txt a "(feat): add two"
push two
commit "$T/wt/twelve/api" src/twelve/a.txt a "(feat): add twelve"
push twelve

# Main moves before the squash of "one".
commit "$T/api" src/main.txt m "(feat): add a file on main"
git -C "$T/api" push -q origin main

# The combined tree: each branch passes alone, and the two fail together.
join() { expect "$1" "$2" "$3" run prove-join.sh api "${@:4}"; }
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
expect join-differs 1 'NOT the proven tree' run prove-join.sh --same api join-x

# The stacked branch joins the squash, also after another commit on main.
kept=$(git -C "$T/api" rev-parse refs/keep/one)
squash=$(git -C "$T/api" rev-parse origin/main)
expect squash-wrong 1 'STOP: the squash is not' \
  run join-squash.sh api five "$kept" "$squash^"
started e "close A5" >> "$RUNS/wf_two/journal.jsonl"
brief Close five > "$RUNS/wf_two/agent-e.jsonl"
expect squash-agent 1 'STOP: an agent works in five' \
  run join-squash.sh api five "$kept" "$squash"
result e >> "$RUNS/wf_two/journal.jsonl"
expect join-squash 0 'joined at' run join-squash.sh api five "$kept" "$squash"
changed=$(git -C "$T/wt/five/api" diff --name-only origin/main HEAD | tr '\n' ' ')
expect squash-diff 0 '^src/five.txt $' echo "$changed"
push five
expect stack-free 0 '== api#5 five' run pr-facts.sh api 5 five

# A second merge gives the proven tree. The clone stands on another branch.
git -C "$T/api" checkout -q -b mine HEAD^
mine=$(git -C "$T/api" rev-parse mine)
pr 2 two "(feat): add two" "$SHAPE"
expect proof-note 0 'base branch moved after api-join-x.proof' run pr-facts.sh api 2 two
expect land-behind 0 'the clone is on mine' \
  run land.sh api 2 two "$(head_of two)" "adds two"
expect branch-kept 0 "$mine" git -C "$T/api" rev-parse mine
git -C "$T/api" checkout -q main
expect join-same 0 'same tree' run prove-join.sh --same api join-x
