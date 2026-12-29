---
name: commit
description: Commit working-tree changes as granular, conventionally-formatted commits, one per concern. Use it when the user asks to commit. Triggers - "/git:commit", "/commit", "commit this", "commit the changes".
---

# Commit code changes

Commit the current working-tree changes. To push them, see `git:push`.

## Grouping

1. Inspect `git status --short` and `git diff`.
2. Decide the groups before you stage anything.
   - Put all edits for one concern (one feature, bug, figure or component) in
     one commit, even across multiple files. Include its patches and fixes.
   - Put unrelated changes in separate commits. Prefer several small commits
     to one mixed commit.
3. Stage each group by path (`git add <paths>`). Never stage unrelated work
   with a blanket `git add`.

## Message format

- Write the subject as `(type): <short, lowercase description>`.
- Use the type that fits: `feat`, `fix`, `update` or `cleanup`.
- Start the description with an imperative verb that says what the commit does
  (add, fix, migrate, move, drop, rewrite, rename, test, …).
  - BAD: `(feat): the timeline as a route, threaded through the page`
  - GOOD: `(feat): migrate timeline to a separate route`
- Keep the subject to one short line that matches the existing `git log` style.
- Add a body only where the reader needs context. Write one short paragraph of
  a few lines at most, with no bullet list.

## Hard rules

- Never add Claude as a co-author. Do not append a `Co-Authored-By` trailer or
  a "Generated with Claude" line to a commit message.
- Do not push unless the user explicitly asks.
- Do not amend or rewrite existing commits unless the user explicitly asks.

## Report

Show `git log --oneline` for the new commits.
