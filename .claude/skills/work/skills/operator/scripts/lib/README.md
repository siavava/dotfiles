# Shared code of the operator scripts

- `arguments.ts`: required arguments, settings, whole numbers and the working
  folder.
- `branch-checks.ts`: branch name, base, signatures, subjects and messages.
- `check-state.ts`: the one rule for a green, red or pending check.
- `files-block.ts`: the text of the Files block.
- `git-names.ts`: file names that git puts in quotes.
- `github.ts`: JSON answers of `gh`, and the fault of a call that fails.
- `ledger.ts`: the ledger file and its rows.
- `ledger-commands.ts`: `init`, `set` and `stalls`.
- `ledger-text.ts`: whitespace, line ends and paths of a ledger.
- `line-width.ts`: the width of added lines.
- `lines.ts`: division and indent of lines.
- `locale.ts`: length of text, and its order in the locale of the caller.
- `markdown-links.ts`: references to markdown files.
- `merge-train.ts`: the steps of one merge.
- `paths.ts`: short, joined and relative paths.
- `processes.ts`: processes that name a worktree.
- `pull-request-checks.ts`: title, head and body of a pull request.
- `pull-request-state.ts`: merge state and check results from GitHub.
- `report.ts`: the `ok`, `WARN` and `FAIL` lines.
- `spawn.ts`: child processes, `git` and `gh`.
- `squash-message.ts`: the subject and body of a squash commit.
- `stall-check.ts`: the stall check of one session, with a time limit.
- `stop.ts`: the exit code and the last message of a script.
- `system-error.ts`: names, texts and numbers of system errors.
- `transcript.ts`: the activity in a session transcript.
- `unpushed.ts`: the checkouts in a folder and their state.
