# Known bugs of the skill scripts

The 47 bugs that the port to TypeScript found are fixed. Each fix has a test
that fails on the code before it. These items are still open.

| No. | Severity | Where | What |
|---|---|---|---|
| 1 | medium | `operator-dashboard` mod, `hooks/ledger.ts` | It splits a ledger row at each `\|` and cuts the handle at the first `(`. A handle with one of these characters is read wrong. |
| 3 | low | swarm `plan.ts restore` | A broken `answer` line in the ledger ends the command with a stack. |
| 4 | low | swarm `plan.ts` | A lost state with only starts (a `runs.txt`, no merge or answer) looks like a new swarm. |
| 5 | low | swarm `clean_ignored` | A name with a space is split, so "My build" also marks each `build` folder as build output. |
| 6 | low | swarm `join.ts prove` | A `PROVE_MINUTES` above about 35,000 is more than the timer can hold. The command would fail at once. Not tested. |

Not proven: no script ran against the real GitHub or with real workflow
agents. The tests use a stand-in for `gh`.
