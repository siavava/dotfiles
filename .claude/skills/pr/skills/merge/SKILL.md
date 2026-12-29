---
name: merge
description: Squash-merge the open pull requests of the current repository, one at a time, each only after every check on its head commit is green. Handles the rebase of the next pull request, stacks, a shared generated inventory and the submodule bump in a parent repo. Trigger on "/pr:merge", "/sm", "squash-merge", "merge the open PRs once green", "merge when green".
---

# Squash-merge

Scope: the pull requests the user names, else every open one by the user.
Merge a bot's pull request only when the user names it.

## Rules

- No `gh pr merge --auto`, merge queue or merge-when-ready.
- Merge one at a time, pinned to the sha the checks ran on.
- Green means every check on the head is `SUCCESS`, `SKIPPED` or `NEUTRAL`.
  On a failure, read the log, then fix the cause or report it. Rerun a
  check once, only when its log shows a flake, and say so.
- Give every wait a deadline.
- Identity, signing and bot trailers: the user's CLAUDE.md.

## Steps

### 1. Survey

```bash
gh pr list --state open --author @me \
  --json number,title,headRefName,headRefOid,baseRefName,mergeStateStatus
gh pr checks <n>
gh api repos/{owner}/{repo} --jq '{allow_squash_merge, delete_branch_on_merge}'
gh api repos/{owner}/{repo}/stacks \
  --jq '.[] | {number, layers: [.pull_requests[].number]}'
```

Order: a pull request's base first, then the green ones, then oldest
first. If a dependent pull request is not in a GitHub stack, retarget it
to the real base after its base merges.

If the same generated file (a `.cloc`, a line or file count) is in two or
more diffs (`gh pr diff <n> --name-only`), read
[references/inventories.md](references/inventories.md) before the first
merge.

### 2. Merge

Before each merge, make the body match the diff, and add any result it
promised "once CI finishes" (`gh pr edit <n> --body-file`).

A layer of a stack (listed by the `stacks` call): read
[references/stacks.md](references/stacks.md) and use its call. `gh pr
merge` cannot merge a layer.

```bash
gh pr merge <n> --squash --match-head-commit <sha> --subject "<title> (#<n>)"
gh pr view <n> --json state,mergeCommit --jq '.state + " " + .mergeCommit.oid'
```

- The user's own pull request keeps GitHub's default squash body. A bot's
  takes `--body` with only the trailer.
- Delete the branch only where the repo deletes branches on merge.
- Confirm `MERGED` and record the sha.

### 3. Catch up the next pull request

Poll `mergeStateStatus` with a deadline while it is `UNKNOWN`. Rebase when
it is `BEHIND` or `DIRTY`, or when the merge changed CI workflow files:

1. In a worktree of the branch: `git fetch origin <base>`, then
   `git rebase origin/<base>`.
2. On a conflict, or if the branch changes a generated file, read
   [references/conflicts.md](references/conflicts.md).
3. Run the repo's lint, typecheck or fast tests. Check that signed commits
   are still signed (`git log --format=%G?`).
4. `git push --force-with-lease`, only to the user's own branch. Ask first
   for someone else's. Ask a bot to rebase its own (`@dependabot rebase`).

Then wait, in the background, and return to step 2:

```bash
timeout 45m gh pr checks <n> --watch --interval 30
```

On a timeout, report the checks still pending.

### 4. Finish

1. Report the base branch's push run for the last merge
   (`gh run list --branch <base> --limit 5`). A run skipped because the
   same tree already passed is a pass.
2. If an inventory was held back, refresh it now
   ([references/inventories.md](references/inventories.md)).
3. If `grep -l <repo> ../*/.gitmodules ../.gitmodules` finds a parent
   repo, read [references/parent-bump.md](references/parent-bump.md)
   before you bump it.
4. Stop every watch you started. Offer to remove the merged branches'
   worktrees.

Report, per pull request: the merge sha, what it needed first, the base
run, and the parent bump's sha and run. Also the inventory refresh's sha,
and each pull request left unmerged with the reason.
