# Red PRs

## Diagnose

- **CI**: find the run by the full head SHA, skipping `event=dynamic` (Dependabot's
  updater):

  ```bash
  gh run list --branch <ref> --json databaseId,headSha,event
  gh run view <id> --json jobs --jq '.jobs[].steps[] | select(.conclusion=="failure") | .name'
  gh run view <id> --log-failed
  ```

- **Vercel preview**: the deployment id is at the end of the CI check's
  `targetUrl`. Run `vercel inspect dpl_<id> --scope <team> --logs` and grep for `[error]`,
  `Restored build cache` and `packages installed`.
- **`failure` deploy status on an intermediate main commit**: usually a build the
  host cancelled for a newer commit. Check only the latest commit.
- **Native-module install failure on main** (`gyp ERR!`, a `prebuild-install`
  fallback): a transient download failure if the previous main run passed that
  step (`gh run list --branch main --event push`) and the commit cannot touch
  native builds. Run `gh run rerun <id> --failed` and watch it.

## Choose the fix

1. **Code made wrong by the bump** (narrowed types, a new lint rule): fix the
   code. Do not pin the dependency back or disable the rule.
2. **Peer mismatch between two bumps**: merge the other PR first. If that is not
   enough, bump the peer in the same branch.
3. **Deploy-only failure** that a clean local production build does not reproduce:
   suspect the host's restored build cache. Push the other fixes first. If a fresh
   build still fails, ask the user to choose: a dashboard redeploy without cache,
   or a no-cache env var.
4. **A major the toolchain cannot run yet**: the error is inside a tool that loads
   the package's internals (`ERR_PACKAGE_PATH_NOT_EXPORTED`, "is not a function"
   from a plugin, a parser that rejects the version). Check every consumer with
   `bun pm view <consumer>@latest peerDependencies --json` (or `npm view`). If the
   peer ranges of the latest releases still end below the major, no code fix
   exists. Example: TypeScript 7.0.2 ships no JS compiler API, `vue-tsc` loads
   `typescript/lib/tsc`, and typescript-eslint peers at `<6.1`. After the user
   agrees:
   - Comment `@dependabot ignore this major version` on the PR. Dependabot closes
     it, deletes the branch, and skips that major until the PR is reopened.
   - Add an `ignore` entry to `dependabot.yml`, with a comment that names the
     blocker:

     ```yaml
     ignore:
       - dependency-name: typescript
         update-types: ["version-update:semver-major"]
     ```

Known fixes:

- `no-useless-assignment`: replace `let svg = ""` before a try that assigns it
  with `let svg: string`.
- Nuxt head links: `rel: "mask-icon"` takes `color` but not `type`.
  `rel: "apple-touch-icon"` takes `type` but not `color`.

## Fix

Work in a scratch worktree, never in the user's checkout. Reproduce the failure
with CI's exact commands first.

```bash
git fetch origin <headRefName>
git worktree add --detach <scratchpad>/prN FETCH_HEAD
cd <scratchpad>/prN && <frozen install>
git alt commit -m "(fix): <what changed>"        # plain git commit without a bot identity
git push origin HEAD:refs/heads/<headRefName>
```

Keep commits small and named for the change (`(fix): drop stray attributes from
the icon links`), never "fix CI".

After your push, Dependabot no longer rebases the branch. If main moves:

```bash
git fetch origin main && git merge --no-commit --no-ff origin/main
git checkout --ours package.json bun.lock      # keep the PR's resolution
# re-apply main's manifest changes to package.json by exact string edits
bun install                                     # regenerates the lock for main's bumps only
bun install --frozen-lockfile --ignore-scripts  # must report no changes
git add package.json bun.lock && git alt commit -m "(update): merge main into the dependency bumps"
```

Then:

1. Check that `git diff --stat origin/main` lists only the PR's files.
2. Run the full production build.
3. Push, and wait for every CI check.
4. Merge the PR, with the squash subject and body from section 1 of `pr:deps`.
5. Remove your scratch worktree: `git worktree remove --force <path>`.

A grouped PR (`gh pr view N --json body` lists its bumps) can hide several
failures behind the first.

For several red PRs, fix in parallel with subagents, one worktree each. Merge the
PRs serially. After each merge, merge main into the next PR's branch.
