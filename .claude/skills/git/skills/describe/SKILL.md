---
name: describe
description: Rewrite terse or generic commit messages on the current branch to describe the actual changes. This rewrites history. Use it when commits have messages such as "update" or "wip". Triggers - "/git:describe", "/describe-commits", "describe the commits", "reword the commit messages", "generic commit messages".
---

# Describe commits

Rewrite vague or generic commit messages (`update`, `wip`, `fix stuff`,
`enrich module`) on the current branch. Each new message names what the commit
changed, derived from the commit's files. This rewrites history.

## Range

- Default to unpushed commits only: `@{upstream}..HEAD`, or `main..HEAD`, or a
  base that the user names.
- If the range contains pushed commits, stop. Tell the user that the rewrite
  requires a force-push (`--force-with-lease`), and wait for explicit approval
  before you rewrite them.
- Confirm the range and count before rewriting.

## Rewrite the messages

- Use `git filter-branch --msg-filter`, or an equivalent rebase reword. Key it
  on each commit's changed files, from
  `git show --name-status --pretty=format: "$GIT_COMMIT"`.
- Rewrite only the generic messages that the user points at, or obvious
  placeholders. Pass every other message through unchanged.
- Derive the description from the changed paths. Prefer Added and Modified
  files. For a move or renumber commit, use the Renamed (destination) or
  Deleted paths.
- Turn file stems into a short readable phrase. Keep the repo's `(type):`
  prefix if it has one.
- Strip any suffix that an earlier run generated before you append a new one,
  so that a second run does not double it.

## Re-sign the range

`git filter-branch` and other history rewrites remove GPG and SSH signatures and
do not apply them again. If `commit.gpgsign=true`, or if the branch's commits
were signed, invoke `git:resign` on the range after the rewrite
(`git rebase -f --gpg-sign <base>`). Then check that `git log --format='%G?'`
shows `G` for every commit in the range.

## Hard rules

- Do not push.
- Change only messages and signatures. Do not change commit content, author or
  dates.
- Keep the `refs/original/` backup that `git filter-branch` creates until the
  user is satisfied.

## Report

Show a sample of messages before and after. Check that 0 generic messages remain
in the range, and report the result. If signing is on, also report whether every
commit shows `G`. Then stop.
