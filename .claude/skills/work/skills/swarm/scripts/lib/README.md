# Shared code of the swarm scripts

Each file holds one concern. An entry file in the folder above reads the
arguments and calls these functions.

## All scripts

- `config.ts`: loads the file that `SWARM_CONFIG` names, adds the defaults and
  does each check that makes a script stop. `loadConfig` writes nothing.
  `openConfig` also makes the scratch, state and worktrees folders. `useRepo`
  returns one repository and makes the folder of its squash messages.
- `config-check.ts`: the faults that `config.ts check` prints: paths that do
  not exist, and prompt texts that hold a password. `patternFaults` of
  `pattern.ts` gives the faults of the patterns.
- `paths.ts`: `~`, symbolic links, and the test if a folder holds another one.
- `files.ts`: reads a text file, asks if a path is a folder, and gives the text
  of a file error.
- `disk.ts`: the free space, in GiB.
- `text.ts`: lines, words, parts of a text and the order of texts.
- `json.ts`: reads a JSON file. An error names the line and the column.
- `ordered-json.ts`: JSON that keeps the order of the keys and the form of a
  number, for the files that a script writes again.
- `pattern.ts`: compiles the `*_re` fields of the configuration. Users write
  them for jq and `grep -E`, and the file header lists what it translates.
  Always use `patternOf`, never `new RegExp(config.…)`.
- `wait-text.ts`: finds a request to wait in the body of a pull request.
- `runs.ts`: tells why the workflow runs on a commit do not allow a merge.
- `run.ts`: starts git, gh and other programs with an empty stdin, no prompt
  and a limit of time. A program that passes its limit gives exit code 124.
- `git.ts`: git commands that more than one script runs.
- `sibling.ts`: the command that starts another script of the folder. The other
  script is a process of its own, so a crash there is never an answer.
- `agents-answer.ts`: asks `agents.ts on` if an agent works in a worktree. Only
  exit code 1 together with the text is a "no". Use it before each removal.
- `parallel.ts`: does one function for each item at the same time, and returns
  the texts in the order of the items.
- `output.ts`: the `Output` that a printing function takes. `terminal` is the
  real one, and `holdOutput` keeps the text in memory.
- `stop.ts`: `Stop` ends a script or one parallel call with an exit code.
  `runMain` is the last line of each entry file. `inSubshell` turns a `Stop`
  into an exit code.
- `slug.ts`: the strict form of a slug.
- `ledger.ts`: adds a line to the ledger with the UTC time.
- `usage.ts`: prints the usage of an entry file.

## `agents.ts`

- `agents-runs.ts`: the workflow runs of a session and their agents.
- `agents-show.ts`: the texts that show the running agents.
- `agents-prompt.ts`: the saved briefs of the packages.
- `agents-end.ts`: the end of a run or of one agent.
- `agents-files.ts`: reads and writes the files, also for `make-run.ts`.
- `agents-text.ts`: the values of a transcript as text.

## `plan.ts`

- `plan-packages.ts`: the package file and its faults.
- `plan-state.ts`: the state files and the ledger lines that hold it.
  `openPlan` reads both, also for the other scripts.
- `plan-order.ts`: the chains, what can start and what is in work.
- `plan-record.ts`: starts, deliveries, answers and a lost state.
- `plan-audit.ts`: finds deliveries that nobody recorded.
- `plan-values.ts`: the form of values and numbers in the output and the files.

## `make-run.ts`

- `make-run-options.ts`: the arguments.
- `make-run-packages.ts`: the packages of a run and the checks before it.
- `make-run-file.ts`: the build slots and the text of the run file.

## `pr.ts`

- `pr-watch.ts`, `pr-ready.ts`, `pr-facts.ts`, `pr-ci.ts`: one subcommand each.
- `pr-report.ts`: the lines of `facts` and the exit code that follows.
- `pr-github.ts`: what the script asks GitHub.
- `pr-checks.ts`: the checks, and the proof for checks that did not start.
- `pr-body.ts`: the title, the labels and the body.
- `pr-message.ts`: the squash message.
- `pr-branch.ts`: the commits and the changes of the branch.
- `pr-base.ts`: a branch that is behind its base.
- `pr-stack.ts`: the packages and open branches below a pull request.
- `pr-tree.ts`: git questions about the worktree.
- `pr-text.ts`: counts and lengths.

## `worktree.ts`

- `worktree-make.ts`, `worktree-clear.ts`, `worktree-later.ts`,
  `worktree-trash.ts`: one subcommand each.
- `worktree-files.ts`: makes, moves and removes folders.
- `worktree-number.ts`: a number that a person gives. `010` is octal. `pr.ts`
  and `land.ts` use its check of the number of a pull request.

## `join.ts` and `land.ts`

- `join-prove.ts`: the combined tree of two branches or more.
- `join-proof.ts`: `join.ts same`, and the files of a proof.
- `join-squash.ts`: a stacked branch after the merge of the one below it.
- `join-merge.ts`: the merge commits.
- `land-call.ts`: the arguments of `land.ts`.
- `land-merge.ts`: the facts that allow a merge, and the squash merge.
- `land-after.ts`: the steps after the merge. None of them stops the script.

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
import { runMain } from './lib/stop.ts'
import { usage } from './lib/usage.ts'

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
exit code 2. `headerText()` returns the full header, for a script that prints
all of it.
