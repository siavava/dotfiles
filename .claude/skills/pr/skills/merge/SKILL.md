---
name: merge
description: Squash-merge the open pull requests of the current repository, one at a time, each only after every check on its head commit is green. Handles the rebase of the next pull request, stacks, a shared generated inventory and the submodule bump in a parent repo. Trigger on "/pr:merge", "/sm", "squash-merge", "merge the open PRs once green", "merge when green".
---

# Squash-merge

Scope: the PRs the user names, else every open PR by the user. Merge a
bot's PR only when the user names it.

## Rules

- No `gh pr merge --auto`, merge queue or merge-when-ready.
- Merge one PR at a time, pinned to the sha the CI checks ran on.
- Green means every CI check on the head commit is `SUCCESS`, `SKIPPED` or
  `NEUTRAL`. If a CI check fails, read its log, then fix the cause or
  report it. Rerun a CI check once, only when its log shows a flake, and
  say so in the report.
- Give every wait a deadline.
- For identity, signing and bot trailers, obey the user's CLAUDE.md.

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

Order: a PR's base before the PR, then the green PRs, then oldest first. If
a dependent PR is not in a GitHub stack, retarget it to the real base after
the PR below it merges.

If the same generated file (a `.cloc`, a line or file count) is in two or
more diffs (`gh pr diff <n> --name-only`), read
[references/inventories.md](references/inventories.md) before the first
merge.

### 2. Merge

Before each merge, make the PR body match the diff. Add any result that the
body promised "once CI finishes" (`gh pr edit <n> --body-file <file>`).

If the PR is a layer of a stack (the `stacks` call in step 1 lists it), read
[references/stacks.md](references/stacks.md) and use its merge call.
`gh pr merge` cannot merge a layer.

```bash
gh pr merge <n> --squash --match-head-commit <sha> --subject "<title> (#<n>)"
gh pr view <n> --json state,mergeCommit --jq '.state + " " + .mergeCommit.oid'
```

- The user's own PR keeps GitHub's default squash body. For a bot's PR, add
  `--body` with only the trailer.
- Delete the branch only if `delete_branch_on_merge` is `true`.
- Check that the state is `MERGED`, and record the merge sha.

### 3. Update the next PR

While the next PR's `mergeStateStatus` is `UNKNOWN`, poll it, with a
deadline. Rebase the PR if the status is `BEHIND` or `DIRTY`, or if the last
merge changed CI workflow files:

1. In a worktree of the branch: `git fetch origin <base>`, then
   `git rebase origin/<base>`.
2. On a conflict, or if the branch changes a generated file, read
   [references/conflicts.md](references/conflicts.md).
3. Run the repo's lint, typecheck or fast tests. Check that signed commits
   are still signed (`git log --format=%G?`).
4. Run `git push --force-with-lease`, only to the user's own branch. For
   another person's branch, ask the user first. For a bot's branch, comment
   so that the bot rebases it (`@dependabot rebase`).

Then wait for the CI checks, in the background, and return to step 2:

```bash
timeout 45m gh pr checks <n> --watch --interval 30
```

On a timeout, report the CI checks that are still pending.

### 4. Finish

1. Find the result of the base branch's push run for the last merge
   (`gh run list --branch <base> --limit 5`). A run skipped because the
   same tree already passed is a pass.
2. If you took an inventory off the branches, refresh it now
   ([references/inventories.md](references/inventories.md)).
3. If `grep -l <repo> ../*/.gitmodules ../.gitmodules` finds a parent
   repo, read [references/parent-bump.md](references/parent-bump.md)
   before you bump it.
4. Stop every watch you started. Offer to remove the merged branches'
   worktrees.

Report, for each PR: the merge sha, what it needed before the merge, the
base run, and the parent bump's sha and run. Also report the inventory
refresh's sha, and each PR left unmerged with the reason.
