---
name: update-deps
description: Merge the current repository's open Dependabot pull requests. Squash-merges the green ones serially, then fixes the red ones from their CI logs, or closes an unsupported bump with a Dependabot ignore. Needs gh with write access. Trigger on "merge the dependabot PRs", "update deps", "deal with the dependency bumps", "more PRs upstream", or after Dependabot opens a batch.
---

# Update dependencies

Scope: the PR numbers the user names, else every open PR by `app/dependabot`.
Confirm merge rights with `gh auth status`.

In `siavava/portfolio`, first read
[references/portfolio.md](references/portfolio.md).

## Rules

- Ask before you change a GitHub or hosting setting, enable auto-merge, merge a
  red PR, or close a PR.
- Never force-push, not even to a bot branch. Merge main into it.
- Never commit to main directly.
- Never run `git stash` in a worktree: the stash is shared with the user's
  checkout.
- Never run the typecheck and the production build at the same time in one
  worktree if both write to the same build directory.
- Start every command with an absolute `cd`.
- Leave files that a new tool version regenerates (a lockfile format change,
  `spago.lock`) uncommitted, and tell the user. Do not touch unrelated modified
  files in the user's tree.

## 1. Detect the conventions

- **Frozen install**, by lockfile: `bun install --frozen-lockfile`,
  `pnpm i --frozen-lockfile`, `yarn --immutable`, `npm ci`,
  `cargo fetch --locked`, `uv sync --locked`.
- **Squash subject**: mirror `git log --format=%s -30`, lowercase after the type.

  | Repo style | Subject |
  | :--- | :--- |
  | `(type): verb …` | `(deps): bump <pkg> to <version>` |
  | `type: subject` | `deps: bump <pkg> to <version>` |
  | `chore(deps): …` | the same form |
  | grouped PR | `… bump <n> <group name> dependencies`, `<n>` from the PR title |
  | other | the PR title |

- **Squash body and identity**: if the user's CLAUDE.md names a bot identity, the
  body is only `Co-authored-by: <bot name> <email>`, and fix commits on bot
  branches use its alias (`git alt commit`). If not, the body is empty and fix
  commits use the default identity. Never add a Claude trailer.
- **Required checks**: the CI jobs plus the deploy status, not informational
  checks (security scanners, "Preview Comments").
- **CI commands**: copy them from `.github/workflows/*.yml`. A lint script that
  runs `--fix` is not the CI check.
- **Merge settings**:
  `gh api repos/{owner}/{repo} --jq '{allow_squash_merge, delete_branch_on_merge}'`.

## 2. Survey

```bash
gh pr list --author app/dependabot --json number,title,headRefName,mergeable,statusCheckRollup \
  --jq '.[] | "\(.number)\t\(.headRefName)\t\(.mergeable)\n  \(.title)\n  checks: \([.statusCheckRollup[] | "\(.name // .context)=\(.conclusion // .state)"] | join(", "))"'
```

Green means that every required check is `SUCCESS`. Order: grouped PRs, then
singles, then red PRs.

## 3. Merge the green PRs

Merge serially: each merge puts the other PRs in conflict on the lockfile, and
two bumps that pass alone can fail together. From the repo root, in the
background (about five minutes per PR):

```bash
~/.claude/skills/update-deps/merge-loop.sh -c "check,Vercel" \
  -t "Co-authored-by: <bot> <email>" \
  "13|(deps): bump 12 minor and patch dependencies" "12|(deps): bump spago to 1.0.5" …
```

`-c` lists the required checks. `-t` is the squash body: omit it for none. The
script requests the rebases, and stops with exit 2 at a red PR and exit 3 at one
that did not merge. Read its output, and do not poll GitHub. An `in_progress` run
in `gh run list --event dynamic` is a rebase on its way.

By hand: comment `@dependabot rebase` on a `CONFLICTING` PR, and merge with
`gh pr merge N --squash --subject "…" --body "…"`. Without `--body`, GitHub pastes
the whole changelog.

## 4. Fix the red PRs

Read [references/red-prs.md](references/red-prs.md) before you act on a red PR, a
CI or deploy failure on main, or a bump the toolchain cannot support.

Read [references/dependabot-config.md](references/dependabot-config.md) before
you edit `.github/dependabot.yml`. Edit it only when the user asked or agreed.

## 5. Verify

- `gh pr list --author app/dependabot` lists only PRs the user excluded.
- Main's latest commit has a `success` CI run (`gh run list --branch main`,
  `gh run watch <id> --exit-status`) and a `success` deploy status
  (`gh api repos/{owner}/{repo}/commits/<sha>/status`).
- A frozen install of main's manifest reports no changes:

  ```bash
  git fetch origin main
  git archive origin/main package.json bun.lock | tar -x -C <scratch-dir>
  (cd <scratch-dir> && bun install --frozen-lockfile --ignore-scripts)
  ```

- `git worktree list` shows no worktree you made (`.claude/worktrees/*` are the
  app's), and `git ls-remote --heads origin 'dependabot/*'` shows no leftover
  branch.

## 6. Report

- The merged commits, in order.
- Each red PR's cause, and what fixed or closed it.
- What is left for the user: uncommitted files, unchanged settings, and their
  local main, which is behind. With `pull.rebase` set, `git pull`
  refuses on a dirty tree: use `git merge --ff-only origin/main` or
  `git pull --no-rebase --ff-only`.
