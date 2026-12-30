# Known bugs of the skill scripts

The bugs that the port to TypeScript found are fixed. Each fix has a test
that fails on the code before it. These items are still open.

| No. | Severity | Where | What |
|---|---|---|---|
| 1 | low | swarm `plan.ts` | If the whole state folder is lost before the first merge or answer, `runs.txt` is lost too, and the swarm looks new. |
| 2 | low | swarm `join.ts prove` | A wrong `PROVE_MINUTES` stops the command only after the branches are merged in the join worktree. |

Not proven: no script ran against the real GitHub or with real workflow
agents. The tests use a stand-in for `gh`.
