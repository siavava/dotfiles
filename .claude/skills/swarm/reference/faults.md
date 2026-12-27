# When something stops

| Sign | Act |
| --- | --- |
| A builder stopped (`stopped: scope`) | answer in the scope file, then start `<id>:build` |
| A closer ended, and its pull request is red or in conflict | start `<id>:close` |
| `land.sh` stopped after the merge | see `landing.md`, "Merge" |
| A package waits and nothing moves | `plan.py audit`: a delivery may have no record |

## An agent ended with no result

1. Look at the branch, the worktree and the pull request.
2. If `agents.py on <slug>` still names the dead agent, run
   `agents.py ended <wf_ id> --agent "<label>"`.
3. Run `make-run.py run.js <id>:<stage>`, start it, and record it with
   `plan.py launched`:

| The work that is done | Stage |
| --- | --- |
| a part of the scope | `build` |
| the scope, with no review or a lost review | `review` |
| the two reviews | `close` |

If `make-run.py` finds no brief for `close`, use `review`, or `--no-brief` to
let the closer do both reviews.

Or continue the same script with the Workflow tool's `resumeFromRunId`. Never do
both.

## A usage limit, or a stop by the user

1. Start nothing new, and stop the runs. Then find their processes in `ps` by
   the worktree and scratch paths, and stop each one.
2. `agents.py ended <wf_ id> --stopped` for each stopped run.
3. Write into the ledger, for each worktree: the branch, the last commit, the
   number of uncommitted files and the stage.
4. On restart, put the packages at the close stage first.

Do not guess when a limit ends.

## Continue in a new session

1. Check in `ps` that no process of the old session works in a worktree.
2. `agents.py ended <wf_ id> --stopped` for each line of `<state>/runs.txt`.
   Until then nothing can merge.
3. If `transcripts` is not `auto`, set the new path. Run `config.py check`.
4. Read each open worktree and start its package again with a stage.

If `plan.py` says that the state is lost, run `plan.py restore`, then
`plan.py audit`.

## CI does not start a job

`ci-state.sh` shows a job that failed with no step: GitHub did not start it,
usually for a billing or spending limit that only the user can correct.

1. Tell the user in the first minutes, with the time of the first such job and
   the text of the annotation.
2. Do not rerun or push for it. Continue local work, and keep the pull requests
   open.
3. If a new pull request has no run at all, close and reopen it one time.
4. If the user allows a local proof, run each job that did not start, in its CI
   form, on the exact head. Comment on the pull request:

   ```text
   LOCAL VERIFIED <full hash>
   - `<job name>`: <command>, exit 0, <counts>
   RESULT: ALL PASS
   ```

   Then merge with `land.sh --local --word "<the user's words>" ...`.
5. When jobs start again, rerun them only on heads that will merge as they are.
   Read one full run on the base branch before you trust the local merges.

## A red job

- Read the log first. Rerun the whole run, never single jobs.
- A job sees the labels from the start of its run. Add a label before the push,
  or read labels live in the job.
- A test that fails only beside others often shares a database or a port.
  Correct it at once in its own small pull request.
- Give a test that is red on a clean base branch an owner at once.

## A closer that does not end

Read its last command in `agents.py now`.

- A long local suite: wait for the end of that command.
- The same gate again after each merge: its brief is old. The branch can be
  pushed when it merges with no conflict.
- A question for the operator: stop the run, mark its end, write the answer into
  the scope file, and start `<id>:close`.

## Disk

Keep the build output in the worktree, never in a shared folder. To free space:

1. `clear-later.sh`, then `du -sh <worktrees>/* | sort -h`.
2. Remove the build folder of a worktree where `agents.py on <slug>` ends with 1
   (no agent).
3. `empty-trash.sh 0` empties the trash now, not after one day.
4. Leave a container volume of unknown origin. Report its size and the command
   to the user.

## Databases

- Name each package's databases with the slug first, and drop them at its end.
  Tens of thousands of leftover files can crash the server.
- Start the scratch server with a new data folder and a high `ulimit -n`. If it
  is slow to start, take a new folder.
- A RAM disk makes live tests faster. Write its device in the ledger, and eject
  it at the end.
- Compare the server version with CI's. Name the cases that only CI can prove.
