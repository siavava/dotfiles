---
name: deps
description: Merge the current repository's open Dependabot pull requests. Squash-merges the green ones serially, then fixes the red ones from their CI logs, or closes an unsupported bump with a Dependabot ignore. Needs gh with write access. Trigger on "merge the dependabot PRs", "update deps", "deal with the dependency bumps", "more PRs upstream", or after Dependabot opens a batch.
---

# Update dependencies

Scope: the PR numbers the user names, else every open PR by `app/dependabot`.
Check your merge rights with `gh auth status`.

In `siavava/portfolio`, first read
[references/portfolio.md](references/portfolio.md).

## Rules

- Ask before you change a GitHub or hosting setting, enable auto-merge, merge a
  red PR, or close a PR.
- Never force-push, not even to a bot branch. Merge main into the branch.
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
- **Squash subject**: match the style in `git log --format=%s -30`, lowercase
  after the type.

  | Repo style | Subject |
  | :--- | :--- |
  | `(type): verb …` | `(deps): bump <pkg> to <version>` |
  | `type: subject` | `deps: bump <pkg> to <version>` |
  | `chore(deps): …` | the same form |
  | grouped PR | `… bump <n> <group name> dependencies`, `<n>` from the PR title |
  | other | the PR title |

- **Squash body and identity**: never add a Claude trailer.
  - If the user's CLAUDE.md names a bot identity, the squash body is only
    `Co-authored-by: <bot name> <email>`. Fix commits on bot branches use the
    bot's alias (`git alt commit`).
  - If not, the squash body is empty, and fix commits use the default identity.
- **Required checks**: the CI jobs plus the deploy status, not informational
  CI checks (security scanners, "Preview Comments").
- **CI commands**: copy them from `.github/workflows/*.yml`. A lint script that
  runs `--fix` is not the CI check.
- **Merge settings**:
  `gh api repos/{owner}/{repo} --jq '{allow_squash_merge, delete_branch_on_merge}'`.

## 2. Survey

```bash
gh pr list --author app/dependabot --json number,title,headRefName,mergeable,statusCheckRollup \
  --jq '.[] | "\(.number)\t\(.headRefName)\t\(.mergeable)\n  \(.title)\n  checks: \([.statusCheckRollup[] | "\(.name // .context)=\(.conclusion // .state)"] | join(", "))"'
```

Green means that the newest result of every required check (section 1) is
`SUCCESS`, `SKIPPED` or `NEUTRAL`. Order: grouped PRs, then single-package PRs,
then red PRs.

## 3. Merge the green PRs

Merge serially: each merge puts the other PRs in conflict on the lockfile, and
two bumps that pass alone can fail together. From the repo root, in the
background (about five minutes per PR):

```bash
~/.claude/skills/pr/skills/deps/scripts/merge-loop.ts -c "check,Vercel" \
  -t "Co-authored-by: <bot> <email>" \
  "13|(deps): bump 12 minor and patch dependencies" "12|(deps): bump spago to 1.0.5" …
```

The script needs `bun` 1.4 or later and no install, but `packages/common` must
be beside the skills. `-c` lists the required checks: copy each name exactly.
`-t` is the squash body: omit it for none. The script requests the rebases and
skips a PR that is merged already. It stops at the first PR that it cannot
merge:

| Exit code | Meaning |
| :--- | :--- |
| 0 | All PRs are merged. |
| 1 | The arguments or `POLL_SECONDS` are wrong. No PR was changed. |
| 2 | A required check is red. |
| 3 | Any other stop. The last line gives the reason. |

Exit 3 comes after a closed PR, a conflict that stays, three refused merges, a
failed `gh` call, or the last try.

The script asks GitHub every 20 seconds (`POLL_SECONDS`), at most 180 times for
each PR. So exit 3 can come after one hour for one PR. A conflict that stays
after a rebase request stops the script after 45 tries (15 minutes).

Read the script's output, and do not poll GitHub. During a wait, a line each
minute gives the state of the required checks. `NOT FOUND` for more than a few
minutes means that the name in `-c` is wrong or the check did not start. An
`in_progress` run in `gh run list --event dynamic` means that Dependabot is
rebasing.

After a stop, correct the cause and run the same command again.

To merge by hand, comment `@dependabot rebase` on a `CONFLICTING` PR, and merge
with `gh pr merge N --squash --subject "…" --body "…"`. Without `--body`, GitHub
pastes the whole changelog.

## 4. Fix the red PRs

Read [references/red-prs.md](references/red-prs.md) before you act on a red PR, a
CI or deploy failure on main, or a bump the toolchain cannot support.

Read [references/dependabot-config.md](references/dependabot-config.md) before
you edit `.github/dependabot.yml`. Edit it only when the user asked or agreed.

## 5. Check the result

- `gh pr list --author app/dependabot` lists only PRs the user excluded.
- Main's latest commit has a `success` CI run (`gh run list --branch main`,
  `gh run watch <id> --exit-status`) and a `success` deploy status
  (`gh api repos/{owner}/{repo}/commits/<sha>/status`).
- A frozen install of main's manifest reports no changes. For Bun:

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
  local main, which is behind. With `pull.rebase` set, `git pull` fails on a
  dirty tree. Use `git merge --ff-only origin/main` or
  `git pull --no-rebase --ff-only`.
