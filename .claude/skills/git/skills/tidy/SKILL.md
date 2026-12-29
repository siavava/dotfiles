---
name: tidy
description: Remove narration and noise comments and dead code from the current diff, a named path or repo-wide, and keep doc-comments and directives. Use it before a commit, or when the user asks to clean up comments. Triggers - "/git:tidy", "/tidy-comments", "tidy comments", "remove the narration comments".
---

# Tidy comments

Delete comments that only narrate the code or restate the obvious. Keep
comments that carry real information. These rules apply to every language.

This skill edits source only. Do not commit or push. Invoke it before
`git:commit`, then review the diff.

## Scope

- Default: the files in the current diff (`git diff --name-only HEAD`) plus
  untracked source files.
- If the user names a path, directory or glob, use that instead.
- If the user says "whole repo", sweep all source, but never touch vendored or
  generated trees: `node_modules`, `dist`, `build`, `.next`, `target`,
  `vendor`, `third_party`, lockfiles, minified files, snapshots.
- If the scope is large, give each directory to a subagent. Each subagent does
  the work itself, checks its changes and reports its counts.

## Delete

- Comments inside a function or method body that narrate the next lines or the
  author's reasoning: `// now we loop`, `// build the map`,
  `# increment counter`, or `// we do X because Y` where the code already
  shows X.
- Step and section dividers (`// --- Setup ---`, `# === helpers ===`).
- Comments that restate a name or type (`// the user store`,
  `// returns bool`).
- Commented-out code. Git history is the archive.
- Narration in templates and markup (pug `//-`, HTML `<!-- ... -->` used as
  notes) and in stylesheets (`// this centers it`).

Remove the whole comment and any blank line it leaves behind. Keep the
surrounding code byte-identical otherwise. If you are not sure that a comment
adds information beyond the code, delete it.

## Keep

Do not touch these comments:

- **Doc-comments on exported or public API**: JSDoc `/** … */` on exports,
  Python module, class and function docstrings, Rust `///` and `//!`, Go doc
  comments, Java and C# `/** … */`.
- **Tooling directives and headers**: `eslint-disable*`, `@ts-expect-error`,
  `@ts-ignore`, `prettier-ignore`, `// nolint`, `# type: ignore`, `# noqa`,
  `# pragma`, `#[allow(...)]`, `// @vite-ignore`, shebangs, encoding lines,
  license and copyright headers.
- **Actionable notes**: `TODO`, `FIXME`, `HACK` or `XXX` with a concrete note.
- **Rare one-line caveats** about a non-obvious trap, where the loss of the
  comment risks a real regression: a browser or OS quirk, an ordering
  requirement, a security reason that the code does not show. Keep the caveat
  terse. If in doubt, delete it.

## Check only what you changed

1. If the project has a linter/formatter or a fast typecheck (eslint, ruff,
   gofmt, cargo check and similar), run them on the changed files. The
   deletions must not change behavior or break lint.
2. Scan the changed files again. No narration may remain, only the comments
   listed under "Keep".

## Report

For each area, give the files touched, the comments deleted, and the
doc-comments and directives preserved. List each caveat you deliberately kept,
with a one-line reason. Then stop.
