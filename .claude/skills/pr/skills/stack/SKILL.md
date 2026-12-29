---
name: stack
description: Split a large change into a stack of small, dependent GitHub pull requests. Create, link, change and sync a stack. To merge one, use /pr:merge. Trigger on "/pr:stack", "/stack", "stack these PRs", "stacked PRs", "split this into smaller PRs", "this PR depends on that one", or when a new pull request must build on an open one.
---

# Stacked PRs

Each layer is one PR. The lowest layer is based on `main`, and each other
layer on the branch below it.

Before the first use of a stack in a repo, read
[references/rollout.md](references/rollout.md).

## When

- **Stack:** a later part needs an earlier part's code, and each part passes
  the CI checks and can be reviewed alone. Use 2 to 4 layers, because a push
  to one layer reruns CI on each layer above it.
- **Separate PRs from `main`:** the parts are independent.
- **One PR:** the diff is small, or a part means nothing without the
  next.
- **Several repos** (`server`, `core`, `cli`): one PR in each, merged in that
  order.

## Rules

- Invoke `pr:rules` (was `pull-request`) for each layer's title and body. For
  branch names, signing and identity, obey the user's CLAUDE.md.
- Each layer passes lint and tests alone. Do not repair a layer in the next one.
- Push the stack once, when all layers are ready.
- Merge only on the user's word, with `/pr:merge` (was `/sm`), never
  `gh pr merge`. Approval of one layer does not cover the layers above it.
- Only one session pushes to a stack's branches.
- Never run these, because they open a prompt or a full-screen view:
  - `gh stack switch` and `gh stack modify`
  - `gh stack` with `view`, `submit`, `init`, `add`, `checkout` or `merge`,
    without arguments

## Setup

Ask the user before you install GitHub's extension. Linking
([references/link.md](references/link.md)) and `/pr:merge` work without it.

```bash
gh extension install github/gh-stack
git config remote.pushDefault origin   # in each clone, prevents a prompt
```

## Create

Choose the layers first, from the base up: the migration, the route, the page.

```bash
gh stack init --base main <branch-1>
# commit the first layer
gh stack add <branch-2>
# commit the second layer
gh stack submit --auto
gh stack view --json
```

`submit --auto` opens draft PRs with made-up titles. Set each title and body
immediately:

```bash
gh pr edit <n> --title "(type): a lowercase clause" --body-file <file>
```

The body describes only its layer. `## What` names the layer below: "Builds on
#41, which adds the table."

## Other procedures

- Link existing PRs, add a PR to a stack, or dissolve a stack:
  [references/link.md](references/link.md).
- Change a layer that has another above it, follow `main`, or rebase:
  [references/rebase.md](references/rebase.md).

## Report

- each layer from the bottom up: number, title, link, state of its CI checks
- the layer to review first
- anything not pushed
