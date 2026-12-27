# Cut a plan into packages

A package is one concern in one repository, built by one agent in a few hours
and delivered by one pull request.

## Method

1. List the changes, with the files that each one touches. First decide any open
   question that changes the cut.
2. Group them by concern. One sentence with no "and" describes a package.
3. Make each interface that two groups use (a trait, schema or module door) a
   small package with no waits.
4. Write `needs`: B waits for A only if B calls, reads or moves something that A
   adds. Write `USER:<question>` for a step that only the user can allow.
5. Write `owns`. Packages that can run together share no file. If two want the
   same file, choose in this order:
   - split the file first, in its own package
   - give it to one package, and let the other name its one small edit
   - make one package wait
6. Move a pin (a new library version) one time, in one package, after the last
   package that the version must hold.
7. Run `plan.py check` and correct each fault. It compares patterns up to the
   first wildcard. If a pair shares no real file, make the pattern more exact.
8. Run `plan.py path`. Shorten a long chain with an interface package.

Name code by symbol and file, never by line. Tell each builder to read the
merged pull requests that its package builds on. Read the open branches with
`plan.py open`, never from a list in a brief.

## The package file

`packages.json` is one object (`examples/packages.json`). The key is the id.

| Field | Meaning |
| --- | --- |
| `repo` | the name of a repository in `swarm.json` |
| `slug` | the branch and the worktree, with no prefix |
| `title` | one line for the reader |
| `kind` | `feature`, `refactor` (no behaviour change) or `solo` |
| `hours` | the weight on the critical path, 1 by default |
| `needs` | ids, or `USER:<question>` |
| `owns` | patterns of the files that only this package changes |
| `light` | `true` for one reviewer: a small change with a strong test, never a migration, a permission rule or a CI change |

`solo` is a measurement or a document, with no reviewer and no pull request.
When `plan.py audit` names it, finish it by hand:

1. Read the report, and copy the result to the notes folder.
2. `plan.py done solo:<wf_ id> <id>`
3. `clear-slug.sh <repo> <slug> solo <last commit that you read>`

## The scope file

`<scopes>/<id>.txt` is the agents' only source of the task. State each fact.
Never write "as before" or "like the other package". The form
(`examples/scope.txt`):

- **Title line:** id, branch, repository and pull request title.
- **WHY:** the problem, and the documents and pull requests to read first.
- **OWNS:** the files, and each shared file with the edit that is allowed.
- **SCOPE:** numbered steps, each decision with its reason, and each point where
  the builder must stop and report.
- **LEFT ALONE:** what a reader can expect here and does not get.
- **MEASURE:** the numbers to write down before and after.
- **DONE:** the commands that prove the package.

## How many at one time

`heavy_slots` is the lowest of these limits. Measure one real build with its
tests first (`du -sh <worktree>`, and `sysctl -n hw.ncpu hw.memsize` on macOS).

| Limit | How to find it |
| --- | --- |
| Processor | `2 * cores / jobs` at most, where `jobs` is the build jobs of each agent. Lower it when tests with a time limit fail |
| Memory | free memory / the peak of one build, a linker and a database included |
| Disk | (free space - `min_free_gib`) / one build folder (2 to more than 7 GB) |
| CI | `packages * pushes * billed minutes of one full run`, against the month's allowance and the runners. If it does not fit, change CI first |

Builders, closers and fixes take a slot. `make-run.py` gives a run the free
slots. `--slots <n>` takes fewer.

Run a benchmark at the end, on an idle machine. Compare speed only on one
machine, and only warn on CI.

## The first packages

Do these first, also when they are not on the critical path:

1. CI runs only the jobs that a change can affect, with an `if` on the job, and
   a full run each night. Then count `min_checks` again (`config.md`).
2. No CI job of a pull request takes more than a few minutes.
3. A gate that holds the standard (file length, formatting, layers). A late gate
   stops each open package.
4. Shared test tools, such as one scratch database helper.
