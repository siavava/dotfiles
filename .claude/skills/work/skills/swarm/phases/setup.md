# Set up a swarm and cut the plan

Needs `git` 2.38 or later, `gh` and `bun` 1.4 or later. The scripts need no
install, but `packages/common` must be beside the skills.

1. Copy both files of `starter/` to the session's notes folder and fill them in.
   Keep the scopes, the ledger and `state` there too: a reboot can clear the
   scratch folder.
2. Make the ledger file and the `worktrees` folder, at their paths in
   `swarm.json`. The checks of step 5 need both.
3. Ask the user for each repo: may workflow agents push and open PRs, and may
   the operator merge each green PR? Write the answer in the ledger and in
   `word`. With no answer, `push` and `merge` stay `ask`.
4. Cut the plan into packages and write their scope files (below).
5. Run `config.ts check` and `plan.ts check` until each prints `0 faults`.
6. Make one worktree and run `prepare` and `gates` in it.
7. Add one row to the ledger for each run.

## Cut the plan

1. List the changes, with the files that each one touches. First decide any open
   question that changes the cut.
2. Group them by concern. One sentence with no "and" describes a package. One
   agent builds it in a few hours.
3. Make each interface that two groups use (a trait, schema or module door) a
   small package with no waits.
4. Write `needs`: B waits for A only if B calls, reads or moves something that A
   adds.
5. Write `owns`. Packages that can run together share no file. If two want the
   same file, choose in this order:
   - split the file first, in its own package
   - give it to one package, and let the other name its one small edit
   - make one package wait
6. Move a pin (a new library version) one time, in one package, after the last
   package that the version must hold.
7. Correct each fault of `plan.ts check`. It compares patterns up to the first
   wildcard. If a pair shares no real file, make the pattern more exact.
8. Run `plan.ts path`. Shorten a long chain with an interface package.

Do these packages first, also when they are not on the critical path:

1. CI runs only the jobs that a change can affect, with an `if` on the job, and
   a full run each night. Then count `min_checks` again.
2. No CI job of a PR takes more than a few minutes.
3. A gate that holds the standard (file length, formatting, layers). A late gate
   stops each open package.
4. Shared test tools, such as one scratch database helper.

## `packages.json`

One object. The key is the id.

| Field | Meaning |
| --- | --- |
| `repo` | the name of a repo in `swarm.json` |
| `slug` | the branch and the worktree, with no prefix |
| `title` | one line that describes the package |
| `kind` | `feature`, `refactor` (no behaviour change) or `solo` |
| `hours` | the weight on the critical path, 1 by default |
| `needs` | ids, or `USER:<question>` for a step that only the user can allow |
| `owns` | patterns of the files that only this package changes |
| `light` | `true` for one reviewer (below) |

Set `light` only for a small change with a strong test, never for a migration, a
permission rule or a CI change.

`solo` is a measurement or a document, with no reviewer and no PR. When
`plan.ts audit` names a `solo` package, finish it by hand:

1. Read the report, and copy the result to the notes folder.
2. Run `plan.ts done solo:<wf_ id> <id>`.
3. Run `worktree.ts clear <repo> <slug> solo <last commit that you read>`.

## The scope file

`<scopes>/<id>.txt` is the workflow agents' only source of the task. State each
fact. Never write "as before" or "like the other package". Name code by symbol
and file, never by line. Name the merged PRs that the package builds on, but
never the open branches: workflow agents read those with `plan.ts open`.

```text
Package A2, branch store-postgres, repository api: (feat): add the postgresql
store.

WHY: the store of A1 loses its rows at a restart. Read first:
docs/design/storage.md and the pull request of A1.

OWNS: src/store/postgres/**, migrations/**. Shared files with a small edit:
src/store/mod.rs (one module line), Cargo.toml (one dependency).

SCOPE:
1. The migration, with an index for each query of the port.
2. The shared conformance suite of A1 runs on this store.
3. If the port cannot express a query, stop at that step and report it.

LEFT ALONE: the old store. A4 removes it after the user agrees.

MEASURE: the round trips of a batch write, before and after.

DONE: the gate of the repository, the conformance suite on a real database, and
one test for each point of the scope that fails without the change.
```

SCOPE gives each decision with its reason, and each point where the builder must
stop and report. LEFT ALONE names each related change that a reader can expect
and that the package does not make.

## `swarm.json`

`starter/swarm.json` shows the fields that are not listed here. A text field can
be a list of lines. A field with a default can be left out.

General fields:

- `state`: the record of packages, runs, squash messages and briefs
- `worktrees`: the parent of all package worktrees, for the swarm only
- `transcripts`: `auto`. If `config.ts check` prints `auto found no session`,
  give `~/.claude/projects/<folder>/<session>/subagents/workflows`
- `disk_path`: the volume that `df` reads. On macOS: `/System/Volumes/Data`
- `min_free_gib`: no worktree or run starts below this free space
- `heavy_slots`: the number of slots (below)
- `model`: `opus` by default. Empty takes the session's model
- `max_columns`: a longer added line is counted as long
- `title_form`, `title_re`: the PR title in words and as a pattern. First read
  the last 20 merged titles of each repo
- `title_max`: the longest squash subject with its PR number, 72 at most
- `sections`: the headings that each body must have. A heading can hold a space
- `merge_prefix`: the first words of a merge commit that a script makes
- `generated_commit`: the command that commits files a tool wrote, unsigned
- `clean_ignored`: the names of git-ignored build files and folders, as a list.
  Each entry is one full name, such as `"dist"` or `"My build"`. A space does
  not divide an entry. Your list replaces the default list. The cleanup keeps a
  worktree that holds any other ignored file
- `hold_re`, `narration_re`, `attribution_re`: patterns of the merge check.
  Change one when it matches a normal word of the project. `config.ts check`
  reports a pattern that is not valid
- `context`, `standard`, `machine`, `never`: text in the workflow agents'
  briefs. Name a secret variable, never its value

Fields of a repo:

- `clone`: the checkout that the worktrees come from
- `base`: `main` by default
- `push`: `yes` or `ask`
- `merge`: `green` (each green PR) or `ask`
- `word`: the user's own words for both, with the date
- `min_checks`: the number of CI checks of one full run (below)
- `no_ci`: `true` only for a repo with no CI, after the user agreed
- `ci_wait_minutes`: the longest wait of the CI watcher
- `heavy`: `true` when a build must take a slot
- `level_clone`: `true` moves the `clone` checkout to the new base after a
  merge. Set it only for a checkout that stays on the base branch
- `pin_worktree`: `true` when the `clone` checkout is a submodule. Without it a
  new worktree shows each file as deleted
- `prepare`: the first command in a new worktree, such as
  `bun install --frozen-lockfile`
- `gates`: the commands that CI runs, and how to choose the tests
- `clean`: the removal of the build output, with an absolute path

### Count `min_checks`

Count on a PR that started each job, and again after each merge that changes CI:

```bash
gh pr view <n> --repo <gh> --json statusCheckRollup \
  --jq '[.statusCheckRollup[] | .name // .context] | unique | length'
```

Results with the same name are one check. A job left out by its own `if` still
counts, as skipped. A workflow left out by a `paths` filter does not count, so
use the smallest correct count there.

### Choose `heavy_slots`

Take the lowest of these limits. Measure one real build with its tests first
(`du -sh <worktree>`, and `sysctl -n hw.ncpu hw.memsize` on macOS).

- **Processor:** `2 * cores / jobs` at most, where `jobs` is the build jobs of
  each workflow agent. Lower the number when tests with a time limit fail.
- **Memory:** free memory / the peak of one build, a linker and a database
  included.
- **Disk:** (free space - `min_free_gib`) / one build folder (2 to more than 7
  GB).
- **CI:** `packages * pushes * billed minutes of one full run`, against the
  month's allowance and the runners. If the total does not fit, change CI first.

Builders, closers and fixes take a slot. `make-run.ts` gives a run the free
slots. With `--slots <n>`, the run takes fewer.

Run a benchmark at the end, on an idle machine. Compare speed only on one
machine, and only warn on CI.
