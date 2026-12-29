---
name: recommit
description: Split a large or mixed working tree into granular, size-capped semantic commits (about 1000 changed lines each at most, where possible). Use it when the uncommitted changes are too many or too mixed for /git:commit. Triggers - "/git:recommit", "/recommit", "split this into commits", "break up the working tree".
---

# Recommit

Split a large or mixed set of uncommitted changes into many small commits, each
with one concern. Examples are a big feature branch, a bulk edit and a long
uncommitted session. For a handful of tidy changes, use `git:commit` instead.

## Grouping

Inspect `git status --short` and `git diff` first. Then group in this order:

1. **By concern.** Put feature, bugfix, cleanup or refactor, config, docs and
   dependency bumps in separate commits. If a diff is ambiguous, read it to
   find its concern. If a file carries two concerns, commit it under the
   dominant one, or split it by hunks with `git add -p` if the hunks separate
   cleanly.
2. **By module or directory.** Within a concern, group by feature area or
   top-level module, so that each commit is a coherent unit.
3. **By size.** Aim for no commit over about 1000 changed lines. Split an
   oversized group into batches by file. A single file or an atomic unit may
   exceed the cap. Do not split one file's diff across commits to meet the
   cap. Name the oversized commit in the report.

## Atomic units

Do not split these across commits:

- A rename or move: the deletion of the old path and the addition of the new
  path.
- A renumber or reorder chain that would leave an inconsistent intermediate
  state.
- A source file and the test that must move or change with it.
- Generated output and the source that produced it.

## Mechanics

- Do not parse `git status --porcelain` to build the list of changed files. It
  collapses untracked directories, and its output breaks on IFS characters.
  Join the output of these two commands with `sort -u`:
  - `git diff --name-only HEAD -- <dir>` (tracked changes and deletions)
  - `git ls-files --others --exclude-standard -- <dir>` (untracked files)
- Iterate with `while IFS= read -r f` and process substitution
  (`done < <(...)`). Counters then persist, and filenames with odd whitespace
  do not break the loop.
- Stage each file by path (`git add -A -- "$f"`). Never stage unrelated work
  with a blanket `git add`.
- Commit a batch when its staged size approaches the cap.
- Match the message convention of the repo (inspect `git log`). The common
  style is `(type): <short, lowercase description>` with
  `feat`/`fix`/`update`/`cleanup`/`docs`.
- Say in each message what that commit changed. Do not use a generic label.

## Hard rules

- Never add Claude as a co-author, and never add a "Generated with" trailer.
- Do not push.
- Do not amend or rewrite already-pushed commits unless the user explicitly
  asks.
- Do not commit submodule pointer bumps, generated caches or secrets unless the
  user asks.
- If commit signing is configured (`commit.gpgsign=true`), commits are signed
  automatically. Do not disable signing.

## Report

Show `git log --oneline` for the new commits and the line counts of the largest
few. Name each commit that exceeds the cap and the reason: a single big file or
an atomic unit. Then stop.
