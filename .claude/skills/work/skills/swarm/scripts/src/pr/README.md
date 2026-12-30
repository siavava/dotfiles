# pr

The state and the facts of a pull request before a merge.

| File | Use |
| --- | --- |
| `index.ts` | the barrel |
| `watch.ts` | `pr.ts watch` |
| `ready.ts` | `pr.ts ready` |
| `facts.ts` | `pr.ts facts` |
| `ci.ts` | `pr.ts ci` |
| `checks.ts` | the checks, and the proof for checks that did not start |
| `body/` | the title, the body and the squash message |
| `branch/` | the branch in its worktree |
| `github/` | what the script asks GitHub |
| `report/` | the lines of `facts` |

The files here import a sub-module from its barrel. Code outside `pr` imports
only from `#pr`.
