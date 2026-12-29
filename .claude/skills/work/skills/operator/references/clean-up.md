# Clean up a finished session

Keep a worktree when its session is `NEEDS USER` or `BLOCKED`, has a draft or open
PR or a queued follow-up, or serves a dev server the user is testing. Keep build
output that a running service uses (the stacks binary under `server/target`).

Remove a worktree only when all of these hold:

- Every checkout in it is clean, with its branch on the remote:
  `scripts/unpushed.sh <worktrees-dir>` prints nothing for it.
- `ps` shows no process that names it, except the memory-mining hook.

1. Remove each nested checkout:
   `git --git-dir=<repo's common dir> worktree remove --force <literal path>`.
   Type absolute paths out: the safety check refuses shell variables.
2. Remove the outer one with `git worktree remove --force`.
3. Prune the repos' worktree lists, delete the merged local branch, and archive
   the session.
4. Once a pin move or fix merges, remove its scratch checkouts from your own
   scratchpad.
