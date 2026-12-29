---
name: rules
description: The shape of every pull request and the rule for merging one. Use it BEFORE you open a pull request, write or edit a PR title or body, or merge. Triggers - "open a PR", "PR body", "PR description", "gh pr create", "gh pr edit", "merge the PR".
---

# Pull requests

For the wording of the body, invoke `text:technical` (was `repo-text`).

## Shape

- **Title**: the commit style, `(type): a lowercase clause`.
- **`## Why`**: the problem or the gap, in one or two paragraphs. Name the
  design document or rule it answers, if one exists.
- **`## What`**: bullets that start with bold words. Files, routes,
  settings and constants in backticks. One line on what is left alone, and
  why.
- **`## Verification`**: what ran (lint, typecheck, specs with their
  counts, the app on the local stack) and what was looked at. Measured
  facts, not adjectives.
- **`<details><summary>Files</summary>`**: the new and changed files.
- **A visual or UI change** has a table of before/after snapshots:
  - one row per place and state (surface, scheme, width)
  - a screenshot in each cell, hosted where the PR can show it (a path on
    the PR's branch, or an image upload)
  - the computed values beside the screenshot, where a picture does not
    show the difference
  - for a large redesign, the most significant samples, five at most
- No Claude attribution in the body.

## Wording

Describe the change, never the request. Do not write "the owner asked for",
"the user wanted", "a follow-up from", "per the brief", "approved" or
"turned it down". State the problem and what the code now does. If a first
attempt was dropped, describe it as a finding about the code, not as a
verdict.

## Merge

Never auto-merge and never arm GitHub's merge-when-ready. The repos have no
required CI checks, so an armed PR merges immediately. Merge by hand, only
when the user asks, and only after every CI check on the head commit has
finished green.
