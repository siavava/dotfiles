# shellcheck shell=bash disable=SC2154
# Part of selftest.sh: the cleanup, the audit, a lost state and the gates.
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

later() { expect "$1" 0 "$2" run clear-later.sh; }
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
  run clear-slug.sh api loose 1 "$twelve"

# The build output goes first, and the rest stays for one day.
expect trash-build 1 '' test -e "$(echo "$T"/wt/.trash/twelve-12-*)/build"
expect trash-stays 0 '' test -e "$(echo "$T"/wt/.trash/twelve-12-*)/worktree"
mkdir -p "$T/wt/.trash/foreign"
expect trash-empty 0 'trash: 0 folders kept' run empty-trash.sh 0
expect trash-foreign 0 '^foreign$' ls "$T/wt/.trash"
expect join-clear 0 'removed the branch join-x' \
  run clear-slug.sh api join-x join "$(head_of join-x)"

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
