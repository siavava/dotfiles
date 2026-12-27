# shellcheck shell=bash disable=SC2154
# Part of selftest.sh: the configuration, the plan and the run file.
expect config 0 '1 repositories, 0 faults' run config.py check
expect no-config 2 'set SWARM_CONFIG' env -u SWARM_CONFIG "$SCRIPTS/config.py" check
expect unknown-repo 2 'no repository "web"' run config.py shell web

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
expect slug-guard 1 'is not a slug' run make-worktrees.sh api:../x
expect worktrees 0 'two/api at .* dirty=0' \
  run make-worktrees.sh api:one api:two api:three api:twelve api:measure
expect worktree-twice 1 'FAILED one/api' run make-worktrees.sh api:one
expect run-waits 2 'A2 waits for A1' run make-run.py "$T/run.js" A2
expect run-gate 2 'A4 is not stacked on one' run make-run.py --stacked "$T/run.js" A4
expect run-twice 2 'two times' run make-run.py "$T/run.js" A1 A1:light
expect run-no-brief 2 'no brief with the findings' run make-run.py "$T/run.js" A3:close
expect run-solo-close 2 'only the stage build' run make-run.py "$T/run.js" P1:close
expect run-too-many 2 '2 slots are free' run make-run.py --slots 3 "$T/run.js" A1
expect run-file 0 'run.js: A3 A1, 2 slots' \
  run make-run.py --no-brief "$T/run.js" A3:close A1:light
expect run-plays 0 'template: pass, most heavy agents at one time 2' \
  node "$TESTS/template.mjs" "$T/run.js"
expect template-plays 0 'template: pass' \
  node "$TESTS/template.mjs" "$TESTS/../template/swarm.js"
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
