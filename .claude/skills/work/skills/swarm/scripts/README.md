# Swarm scripts

The scripts run on [bun](https://bun.sh) 1.4 or later. No other runtime is
necessary. They start only `git` and `gh`, and the gate commands of the user.

| File | Use |
| --- | --- |
| `config.ts` | checks the configuration that `SWARM_CONFIG` names |
| `plan.ts` | the packages: what can start, what is merged, what waits |
| `make-run.ts` | writes the workflow script of a run from the template |
| `agents.ts` | the agents of the runs, from their transcripts |
| `worktree.ts` | makes worktrees, and moves finished ones to the trash |
| `pr.ts` | the state and the facts of a pull request before a merge |
| `join.ts` | tests open branches together, and moves a stacked branch |
| `land.ts` | merges one pull request and does the steps after the merge |
| `run-template.js` | the workflow that `make-run.ts` copies |

The header of each file shows its options. `lib/README.md` tells what each
module does and how to write an entry file.

`run-template.js` stays JavaScript. The Workflow tool runs a copy of it, and
that tool does not read TypeScript. The template cannot import a file.

## Tests

```sh
bun install --frozen-lockfile
bun run test
bun run typecheck
```

`bun run test` runs four files at the same time. `bun test` runs one file after
the other and needs about two minutes. `bun test join` runs the files with this
word in their names.

Some tests compare a result with `test/expected/<name>.json`. After an intended
change of an output, record the file again and read the difference:

```sh
RECORD_EXPECTED=1 bun test plan.cases
git diff test/expected
```

Record with all tests of the file, not with `-t`. `test/README.md` describes the
kinds of test.
