# Clean up a finished session

Keep a worktree when its session meets any of these conditions:

- Its state is `NEEDS USER` or `BLOCKED`.
- It has a draft or open PR, or a queued follow-up.
- It serves a dev server the user is testing.

Keep build output that a running service uses (the stacks binary under
`server/target`).

Remove a worktree only when all of these hold:

- `scripts/unpushed.ts <worktree>` prints nothing and ends with exit code 0.
  Give it the outer worktree, without checkout names.
- You checked by hand what the script does not see (below).
- `ps` shows no process that names it, except the memory-mining hook.

## What `unpushed.ts` proves

The script finds the folder you give it, if it is a checkout, and each checkout
up to six folders below it, with any name. It fetches `origin` in each one. No
output proves, for each of these checkouts:

- `git status` shows no changed and no untracked file.
- The remote has each commit of `HEAD`: in the remote upstream of the branch,
  or in the default branch of `origin`.

A line `<path> FAULT <reason>` means that the state of `<path>` is not known.
Find the cause. Do not remove the worktree. `.` is the folder you gave. If you
add checkout names, no output proves nothing about the other checkouts.

The script does not see these things. Check them before you remove a worktree:

- files that git ignores, such as a `.env`
- stashes, and commits on a local branch that is not checked out
- a checkout more than six folders deep, in `node_modules`, or behind a link
  that is not directly below the folder

## Steps

1. Remove each nested checkout:
   `git --git-dir=<repo's common dir> worktree remove --force <literal path>`.
   Write each absolute path in full: the safety check refuses shell variables.
2. Remove the outer worktree with `git worktree remove --force`.
3. Prune the repos' worktree lists, delete the merged local branch, and archive
   the session.
4. After a pin move or a fix is merged, remove its scratch checkouts from your
   own scratchpad.
