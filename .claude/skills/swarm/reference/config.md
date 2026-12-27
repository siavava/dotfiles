# Set up a swarm

Needs `git` 2.38 or later, `gh`, `jq`, `python3` and `timeout`.

1. Ask the user for each repository: may agents push and open pull requests, and
   may the operator merge each green one? Write the answer in the ledger and in
   `word`. With no answer, `push` and `merge` stay `ask`.
2. Copy `examples/swarm.json` to the session's notes folder and fill it in. Keep
   the packages, scopes, ledger and `state` there too: a reboot can clear the
   scratch folder.
3. Write the packages and their scope files (`plan.md`).
4. Run `config.py check` and `plan.py check` until each prints `0 faults`.
5. Make one worktree and run `prepare` and `gates` in it.
6. Write the ledger, with one row for each run.

## General fields

`examples/swarm.json` shows the fields that are not listed here. A text field
can be a list of lines. A field with a default can be left out.

- `state`: the record of packages, runs, squash messages and briefs
- `worktrees`: the parent of all package worktrees, for the swarm only
- `transcripts`: `auto`. If `config.py check` cannot find the folder, give
  `~/.claude/projects/<folder>/<session>/subagents/workflows`
- `disk_path`: the volume that `df` reads. On macOS: `/System/Volumes/Data`
- `min_free_gib`: no worktree or run starts below this free space
- `heavy_slots`: builds at one time for all runs together (`plan.md`)
- `model`: `opus` by default. Empty takes the session's model
- `max_columns`: a longer added line is counted as long
- `title_form`, `title_re`: the pull request title in words and as a pattern.
  Read the last 20 merged titles of each repository first
- `title_max`: the subject with its number, 72 at most
- `sections`: the headings that each body must have
- `merge_prefix`: the first words of a merge commit that a script makes
- `generated_commit`: the command that commits files a tool wrote, unsigned
- `clean_ignored`: git-ignored build output. The cleanup keeps a worktree that
  holds any other ignored file
- `hold_re`, `narration_re`, `attribution_re`: patterns of the merge check.
  Change one when it matches a normal word of the project
- `context`, `standard`, `machine`, `never`: text in each prompt. Name a secret
  variable, never its value

## Fields of a repository

- `clone`: the checkout that the worktrees come from
- `base`: the base branch, `main` by default
- `push`: `yes` or `ask`
- `merge`: `green` (each green pull request) or `ask`
- `word`: the user's own words for both, with the date
- `min_checks`: the number of checks of one full run (see below)
- `no_ci`: `true` only for a repository with no CI, after the user agreed
- `ci_wait_minutes`: the longest wait of the CI watcher
- `heavy`: `true` when a build must take a slot
- `level_clone`: `true` moves the clone to the new base after a merge. Only for
  a checkout that stays on the base branch
- `pin_worktree`: `true` when the clone is a submodule. Without it a new
  worktree shows each file as deleted
- `prepare`: the first command in a new worktree, such as
  `bun install --frozen-lockfile`
- `gates`: the commands that CI runs, and how to choose the tests
- `clean`: the removal of the build output, with an absolute path

## Count `min_checks`

Count on a pull request that started each job, and again after each merge that
changes CI:

```bash
gh pr view <n> --repo <gh> --json statusCheckRollup \
  --jq '.statusCheckRollup | length'
```

A job left out by its own `if` still counts, as skipped. A workflow left out by
a `paths` filter does not, so use the smallest correct count there.
