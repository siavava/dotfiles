# plan

The packages of a swarm: their waits, their owners and their state.

| File | Use |
| --- | --- |
| `index.ts` | the barrel |
| `packages.ts` | the package file and its faults |
| `state.ts` | the state files and the ledger lines that hold it |
| `order.ts` | the chains, what can start and what is in work |
| `record.ts` | starts, deliveries, answers and a lost state |
| `audit.ts` | finds deliveries that nobody recorded |
| `values.ts` | the form of values and numbers in the output and the files |

`openPlan` reads the packages and the state, also for the other scripts.
