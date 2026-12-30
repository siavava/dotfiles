# Known bugs in the skill scripts

The port of the scripts to TypeScript kept the behaviour of the old scripts,
bugs included. This file lists each bug that the port found. Each one now has
tests around it, so a fix is a small change.

Remove an entry when its fix is merged. Remove the file when it is empty.

Severity: **high** can merge, delete or pass a check wrongly. **medium** gives
a wrong result that a person can see. **low** is a wrong text or a rare input.

## `work:swarm` (`work/skills/swarm/scripts`)

| # | Severity | Script | Bug |
|---|---|---|---|
| S1 | high | `join.ts prove`, `worktree.ts trash` | `PROVE_MINUTES=<word>` or `trash <word>` prints an error and ends with exit code 0. `prove` can then give 0 with no proof. |
| S2 | high | `worktree.ts make` | A `min_free_gib` with a fraction, or a disk that is not known, turns the free-space check off. |
| S3 | medium | `lib/runs.ts` | A workflow run whose name holds the word "true" counts as the last run of its workflow, so an old red run can stop a merge. |
| S4 | medium | `worktree.ts clear` | A dot in a slug matches any character in the check "another worktree has this branch". Branch `a.b` stays when `a-b` has a worktree. |
| S5 | medium | `pr.ts facts --local` | The slug is read as a pattern in the proof check, so a dot matches any character. |
| S6 | medium | `pr.ts ci` | It lists at most 30 pull requests for each repo, because it passes no limit. The other lists use 100. |
| S7 | medium | `pr.ts facts` | "added lines over N columns" counts bytes. A line with accents or box characters is reported too early. |
| S8 | medium | `pr.ts facts` | The limits of the title, the subject and the body count bytes when the locale is not UTF-8. |
| S9 | medium | `plan.ts launched` | It adds the run to `runs.txt` before it makes the state folder, so it crashes when that folder is absent, and the run is listed with no state. |
| S10 | medium | `plan.ts`, all commands | A lost or broken state file gives a raw crash, not a `config:` message that names `plan.ts restore`. |
| S11 | medium | `agents.ts now`, `said` | A transcript that is cut in the middle of a multi-byte character, or half of a surrogate pair in a text, ends the command with exit code 2. Only a cut in the JSON is tolerated. |
| S12 | low | `config.ts check` | It does not report a `*_re` pattern that does not compile. The scripts that use the pattern stop later. |
| S13 | low | `config.ts` | A name in `sections` that has a space becomes two names. |
| S14 | low | `agents.ts prompt` | A transcript with no user message ends with an empty reason (`agents: `). |
| S15 | low | `agents.ts ended` | With `transcripts: auto` and no session, it looks for the run in the current folder. |
| S16 | low | `pr.ts facts --local` | The comment says "the newest comment", but all matching comments of the account count together. |
| S17 | low | `plan.ts audit` | With several repos that fail, it prints one error for each. |
| S18 | medium | `plan.ts done`, `phases/landing.md` | `done <repo#n> <id>` writes no ledger line for a package that is not solo. The text says that `land.ts` logs each merge, so a delivery that is recorded by hand is lost by `plan.ts restore`. |
| S19 | medium | `phases/setup.md` | Step 4 wants `0 faults`, but the ledger is written in step 6, and no step makes the `worktrees` folder. Without the ledger `config.ts check` gives a fault and `plan.ts check` ends with a raw `[Errno 2]`. |
| S20 | low | `agents.ts ended`, `phases/faults.md` | With `--agent` or `--stopped` it refuses when the agent wrote an event in the last minute. The text and the usage do not say to wait one minute. |
| S21 | low | `phases/landing.md` | `git diff --stat origin/<base> HEAD` after `join.ts squash` also lists the files of other merged packages as deletions when the base moved. `origin/<base>...HEAD` would not. |
| S22 | low | `config.ts check`, `phases/setup.md` | With `transcripts: auto` and no session id, the message is `"transcripts" does not end with /subagents/workflows`. It does not say that `auto` found no session. |

## `work:operator` (`work/skills/operator/scripts`)

| # | Severity | Script | Bug |
|---|---|---|---|
| O1 | high | `merge-train.ts` | It reads the `conclusion` and `status` of a check, but not the `state` of a commit status (the kind that Vercel posts). Such a check stays "pending", and the train ends at its time limit with exit code 3 when the status is green or red. |
| O2 | medium | `merge-train.ts` | A closed pull request waits until the time limit. |
| O3 | medium | `merge-train.ts` | A backslash in a PR title is doubled in the squash subject. |
| O4 | medium | `check-branch.ts` | The skip pattern of the width check loses its backslashes, so a name such as `src/block` is skipped. A lock file with a space in its name is not skipped. |
| O5 | medium | `check-branch.ts` | The width check counts bytes, so a line that is not ASCII looks wider. An added line that starts with `++ ` is read as a file name. |
| O6 | medium | `check-branch.ts`, `merge-train.ts` | The lengths of the title, the subject and the body count bytes when no UTF-8 locale is set. |
| O7 | medium | `unpushed.ts` | With a relative root it reports only the first checkout. |
| O8 | medium | `files-block.ts` | Copied (`C`) and type-changed (`T`) files are left out. |
| O9 | medium | `ledger.ts` | A `|` in a handle or an id breaks the row. A handle that holds ` (` is never found again. |
| O10 | low | `ledger.ts stalls` | The stall check had a limit of 60 seconds as a child process. The port calls it in the same process with no limit. |
| O11 | low | `merge-train.ts` | `WAIT_SECONDS` must be a plain number. The shell version also took an expression (`45*60`). |
| O12 | high | `unpushed.ts`, `references/clean-up.md` | The text says that no output means "every checkout in it is clean", and that is the gate before `worktree remove --force`. The script looks only at `<dir>/<session>/<name>` for ten fixed names. A dirty checkout directly below the folder, the outer worktree, and a nested repo with another name are skipped. The text does not name the optional name arguments. |
| O13 | medium | `merge-train.ts` | A `gh` call that fails (no sign-in, no network) reads as "not ready", so the train waits the full time limit before `STOP: timed out`. |
| O14 | medium | `merge-train.ts`, `references/check-in.md` | The text says the output ends in `train done` or a `STOP` line. With `REPO` or `MSG_DIR` absent there is only an error on stderr. With no PR number it prints `train done` and merges nothing. |
| O15 | low | `ledger.ts stalls`, `SKILL.md` | A `starting` or `working` session with no `wt` is skipped with no line. The command can also print `<handle>: no transcript`, which the text does not name. |
| O16 | low | `files-block.ts`, `pr-body.md` | A file name that is not ASCII comes out quoted (`"caf\303\251.md"`), because git quotes it. `git -c core.quotePath=false diff` in the text would prevent that. |
| O17 | low | `references/check-in.md` | The text does not say that `<name>` of `cloc-refresh.ts` is the repo name in the `.cloc` header. |

## `pr:deps` (`pr/skills/deps`)

| # | Severity | Script | Bug |
|---|---|---|---|
| D1 | high | `merge-loop.ts` | A check with "error" in its name is always red. |
| D2 | high | `merge-loop.ts` | A check that ended as `TIMED_OUT` is not red. The loop waits the full 180 tries (one hour). |
| D3 | medium | `merge-loop.ts` | Two results for one check name never count as green, and the loop waits the full 180 tries. |
| D4 | low | `merge-loop.ts` | With `-c ""` and a null list of checks, the answer differs from the shell version. `gh` does not send a null list for a real pull request, as far as is known. |
| D5 | medium | `merge-loop.ts` | It has no early check for a pull request that is merged already. When GitHub gives `UNKNOWN` for it, the loop waits the full 180 tries. When GitHub gives `MERGEABLE`, the loop sends a second merge. |
| D6 | medium | `merge-loop.ts` | A check is red only when the pull request is `MERGEABLE`. A `CONFLICTING` one with a failed check waits the full 180 tries, then ends with exit code 3. |
| D7 | low | `merge-loop.ts` | A space after the comma in `-c "check, Vercel"` makes the second name never match, so the loop waits the full 180 tries. |
| D8 | low | `pr:deps` `SKILL.md` | The text does not say that exit code 3 can take one hour (180 tries of 20 seconds), that wrong usage ends with 1, or that `POLL_SECONDS` sets the interval. |

## Decisions that the fixes need

- S7, S8, O5, O6: count characters or display columns?
- O1, D1 to D3: one shared rule for "a check is green, red or pending" would
  fix all four. `work:swarm` already has one in `lib/pr-checks.ts`.
- S4, S5: compare the slug as plain text.
