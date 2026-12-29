---
name: cp
description: Tidy comments, commit the working-tree changes, then push (shorthand for /git:tidy, /git:commit and /git:push). Use it when the user asks for all three in one step. Triggers - "/git:cp", "/cp", "tidy, commit and push".
---

# Tidy, commit and push

Invoke these three skills in order, and obey every rule in each one:

1. `git:tidy`, on its default scope. Include its edits in the commits of
   step 2. Never give the tidy edits a commit of their own, and never mention
   the tidy in a commit message.
2. `git:commit`. If there is nothing to commit, say so and skip step 3.
3. `git:push`.

`git:tidy` says not to commit, and `git:commit` says not to push unless asked.
Here, continue to the next step: `git:cp` is the request to commit and push.

These rules have no exception in `git:cp`:

- Never amend an existing commit.
- Never force-push. If the push is rejected, stop and report the rejection. Do
  not pull, rebase or merge.
