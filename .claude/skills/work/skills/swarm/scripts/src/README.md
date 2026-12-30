# Modules of the swarm scripts

Each folder is one module. An entry file in the folder above reads the arguments
and calls these functions. The code that is not about swarms (output, stops,
programs, `git`, `gh`, text, files, JSON, numbers, usage and the state of a
check) is in `packages/common`. Import it from `@skills/common/<module>`.

| Folder | Use |
| --- | --- |
| `agents/` | the agents of the runs, from their transcripts |
| `config/` | the configuration that `SWARM_CONFIG` names |
| `join/` | branches tested together, and stacked branches |
| `land/` | the merge of one pull request, and the steps after it |
| `ledger/` | the ledger of the operator |
| `make-run/` | the run file from the template |
| `plan/` | the packages: waits, owners and state |
| `pr/` | the state and the facts of a pull request |
| `sibling/` | the command that starts another script of the folder |
| `slug/` | the form of a slug |
| `worktree/` | the worktrees and the trash |

## Imports

Code outside a module imports from its barrel, `index.ts`, by the name of the
module: `import { openPlan } from '#plan'`. `imports` in `package.json` maps the
names, so nothing must be installed. A new module needs a line in `imports` and
in `exports`.

Files of one module import each other directly (`./state.ts`). The barrel names
each export that other modules, entry files or tests use. The modules have no
import cycle.

## First line of an entry file

Copy the first line below as it is. Agents start the scripts in a checkout, and
plain `bun` reads the `.env` and the `bunfig.toml` of the current folder. It
would then run the `preload` files of that checkout and take its variables.
For the same reason, start another script by its path, not with `bun <file>`.

## Usage text

The header doc-comment of an entry file starts on line 2 and holds the usage.
The first form starts with `usage:`. Each other form has 8 spaces after the
star. An empty line ends the usage.

```ts
#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * usage: pr.ts watch [minutes]
 *        pr.ts facts [--local] <repo> <pr> <slug>
 *
 * watch  Waits until a pull request can go to the merge check.
 */
import { runMain } from '@skills/common/output'
import { usage } from '@skills/common/usage'

async function main(): Promise<number> {
  if (process.argv.length < 3) {
    usage()
  }

  return 0
}

if (import.meta.main) {
  await runMain(main)
}
```

`usage()` prints these lines on stdout with `# ` before each one and ends with
exit code 2. `help()` prints the full header on stderr and ends with the same
code.
