---
name: push
description: Push the current branch to its remote. Use it when the user asks to push commits. Triggers - "/git:push", "/push", "push this", "push the branch".
---

# Push the current branch

To commit changes first, see `git:commit`.

1. Run `git status -sb`. Check the current branch and its upstream: ahead,
   behind, or no upstream set.
2. If the branch has an upstream, run `git push`. If it has no upstream, run
   `git push -u origin <current-branch>`.
3. Show the command output, including any rejection.

## Hard rules

- Never force-push (`--force` or `--force-with-lease`) unless the user
  explicitly asks for it.
- Push only the current branch. Do not push tags or other branches unless the
  user asks.
- If the push is rejected (for example, a non-fast-forward), stop and report
  the rejection. Do not pull, rebase, merge or force-push unless the user
  tells you to.
