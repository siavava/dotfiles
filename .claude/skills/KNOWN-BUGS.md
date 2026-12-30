# Known bugs of the skill scripts

The 47 bugs that the port to TypeScript found are fixed. Each fix has a test
that fails on the code before it. These items are still open.

| No. | Severity | Where | What |
|---|---|---|---|
| 1 | medium | `operator-dashboard` mod, `hooks/ledger.ts` | It splits a ledger row at each `\|` and cuts the handle at the first `(`. A handle with one of these characters is read wrong. |
| 2 | low | swarm `worktree.ts make`, `make-run.ts` | The free space is compared with the floor in whole GiB. With a floor of 2.5, a disk with 2.7 GiB free is refused. |
| 3 | low | swarm `plan.ts restore` | A broken `answer` line in the ledger ends the command with a stack. |
| 4 | low | swarm `plan.ts` | A lost state with only starts (a `runs.txt`, no merge or answer) looks like a new swarm. |
| 5 | low | swarm `clean_ignored` | A name with a space is split, so "My build" also marks each `build` folder as build output. |
| 6 | low | swarm `join.ts prove` | A `PROVE_MINUTES` above about 35,000 is more than the timer can hold. The command would fail at once. Not tested. |
| 7 | low | swarm and operator, long-line count | An added line whose text starts with `++` is not counted. |
| 8 | low | `pr:deps` `merge-loop.ts` | A `gh` call has no time limit. A call that hangs blocks the script. |
| 9 | low | the state of a check | When one name has several results, the swarm and the operator count each one. `pr:deps` counts the newest. |

Not proven: no script ran against the real GitHub or with real workflow
agents. The tests use a stand-in for `gh`.
