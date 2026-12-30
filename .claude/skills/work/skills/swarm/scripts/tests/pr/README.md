# Tests of pr

The tests of `src/pr/` and `pr.ts`.

| File | Use |
| --- | --- |
| `functions.spec.ts` | the functions of the module |
| `ci.spec.ts` | `pr.ts ci` |
| `facts.spec.ts` | `pr.ts facts` |
| `local.spec.ts` | `pr.ts facts --local` |
| `ready.spec.ts` | `pr.ts ready` |
| `watch.spec.ts` | `pr.ts watch` |
| `cases.ts` | runs the cases and compares them with the record |
| `swarm.ts` | the throwaway swarm of the cases |
| `body/` | the words that ask to wait |
| `github/` | the workflow runs that allow a merge |
| `report/` | the counts |
| `expected/` | the recorded results, one file for each part |
