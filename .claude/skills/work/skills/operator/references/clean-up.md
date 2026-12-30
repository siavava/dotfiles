# Clean up a finished session

Keep a worktree when its session meets any of these conditions:

- Its state is `NEEDS USER` or `BLOCKED`.
- It has a draft or open PR, or a queued follow-up.
- It serves a dev server the user is testing.

Keep build output that a running service uses (the stacks binary under
`server/target`).

Remove a worktree only when all of these hold:

- Every checkout in it is clean, with its branch on the remote:
  `scripts/unpushed.ts <worktrees-dir>` prints nothing for it.
- `ps` shows no process that names it, except the memory-mining hook.

1. Remove each nested checkout:
   `git --git-dir=<repo's common dir> worktree remove --force <literal path>`.
   Write each absolute path in full: the safety check refuses shell variables.
2. Remove the outer worktree with `git worktree remove --force`.
3. Prune the repos' worktree lists, delete the merged local branch, and archive
   the session.
4. After a pin move or a fix is merged, remove its scratch checkouts from your
   own scratchpad.
