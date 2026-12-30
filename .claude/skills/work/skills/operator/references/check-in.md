# Check in a sub-session's work

1. Run `scripts/check-branch.ts <worktree>`. If the PR is open, add
   `--pr <n> --repo <owner/name>`. The script checks the branch name,
   ancestry, signatures, subjects, attribution, the width of added lines, stray
   processes, and the PR's title, head and body wording. Send each `FAIL` back
   to the sub-session. Do not rewrite a signed commit only because its body is
   long.
2. Read the PR body against the diff. Remove any claim the diff does not show.
3. Write the squash body to `<n>.body` in `MSG_DIR`: one short paragraph, no
   list. `<n>.subject` replaces a title too long for 72 characters with its
   ` (#N)`.
4. Run `scripts/merge-train.ts <n>…` in the background with `REPO`, `MSG_DIR`
   and `MIN_CHECKS` (the number of CI checks a full run shows on that repo;
   checks with the same name count once). Write each number as a plain number
   (`WAIT_SECONDS=2700`, not `45*60`). The last line of stdout is `train done`,
   or has `STOP:` with the reason. A `STOP` has an exit code that is not 0. An
   absent variable, no PR number, a closed PR and a failed `gh` call also give a
   `STOP`. If a `gh` call failed, read its error on stderr, correct the cause
   and run the train again. A PR that is already merged does not stop it.
5. On a red CI check, read the log. Fix a few lines yourself, in a signed
   commit, or send the PR back to the sub-session with the log. Rerun a flake
   once, and say so.
6. After the merge, check that the squash message has no trailer except
   `Co-authored-by: evilalt <…>` on a bot's PR, and that
   `gh run list --branch main --limit 1` shows `completed success`. Send the
   sub-session the merge sha.

Several PRs on one repo: merge the oldest green one first. Rebase the next only
when `mergeStateStatus` is `BEHIND` or `DIRTY`.

Keep inventories (`.cloc`, any tracked count) out of feature PRs. After a
batch's last merge on a repo, refresh its inventory once
(`scripts/cloc-refresh.ts <checkout> <name>`) with `git alt commit`, as its own
PR on a product repo. `<name>` is the repo name in the first line of its
`.cloc`: `# <name> — source inventory`.
