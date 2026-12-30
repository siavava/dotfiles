# Merge the packages

## Merge

1. Run `pr.ts watch` in the background.
2. Give the output file of `pr.ts watch` to `pr.ts ready`, or one PR to
   `pr.ts facts`. Then do the merge check.
3. Run `land.ts <repo> <n> <slug> <head> "<note>" <id> ...` with the full hash
   that you read and each package that the PR delivers. Give the call 10
   minutes. With `"merge": "ask"`, add `--word "<the user's words>"`.
4. A branch behind its base may merge. Then read the run on the base branch
   before the next group of merges.
5. Run `worktree.ts later` after each group.

If `land.ts` stops after the merge, call it again as `land.ts --after` with the
same arguments.

## The merge check

`!!` starts a fault that blocks the merge. `??` starts a text that can be a
request to wait. If you read the text and it is not such a request, give
`land.ts` the option `--not-a-wait "<why>"`. Check the title, body and pictures
against the `pr:rules` skill, then read:

1. **Title:** true for the diff, with a concrete verb. Correct it with
   `gh pr edit <n> --title`.
2. **Body:** all of it. The script misses a wait such as "this needs the new
   server first".
3. **Areas:** a file outside the owned files needs a reason in the body.
4. **Behaviour changes and what is not verified:** copy each one that matters
   into the ledger, with an owner.
5. **Squash message:** agrees with the diff. A `<n>.subject` file has no number.
6. **`commits:`:** authored commits are `G`. A commit of the identity for
   generated files is `N` and holds only such files.
7. **Folders changed on both sides:** read both changes. Prove the combined tree
   when they meet.

## When to repeat a gate

| Event | Repeat |
| --- | --- |
| The base moved, and the branch merges with no conflict | nothing |
| The base moved, and the merge has a conflict | format, linter, tests of the files in conflict |
| A review fix after the gate | the tests that the fix touches |
| Two branches meet in one module | the combined tree, one time |
| A red job that the change cannot cause | the whole CI run, one time |
| The tree equals a tree that CI tested | nothing |
| A build or test ran when its agent was stopped | that command |
| Before a deploy | one full run on the exact commit |

## Join: the combined tree

Prove the combined tree when open branches meet in one module or schema, in an
interface and its callers, or in a list that a test compares. A merge with no
conflict is not a proof.

1. Order: the critical path first, then the smaller change.
2. Run `join.ts prove <repo> join-<name> <branch> ...`. On a conflict, resolve
   it in the join worktree, keep the intent of both sides, commit, and run the
   same line again.
3. Run it again with `-- <command>`: the compiler, the linter and the tests of
   the modules where the branches meet.
4. Merge the first branch.
5. Merge the base into the second branch, and make its files the same as in the
   join worktree.
6. After the last merge, run `join.ts same <repo> join-<name>`. If the base also
   took other commits, compare only the files of the branches.
7. Run `worktree.ts clear <repo> join-<name> join <last commit of the join>`.

When a branch leaves the group, take a new join name.

For more than three branches, one agent makes the join and another reviews the
resolutions. Neither changes the worktrees of the packages.

## Stacked branches

Stack a package only when it waits for one open PR and nothing else. A stack has
two levels at most.

```bash
worktree.ts make <repo>:<upper slug>:<lower slug>
make-run.ts --stacked run.js <upper id>
```

1. Name the lower branch and its PR in the scope file of the upper package. The
   closer stops before the push.
2. After the squash merge of the lower branch, run
   `join.ts squash <repo> <slug> <last lower head> <squash>`. The last head is
   at `refs/keep/<lower slug>`. On a conflict, resolve it, commit and run the
   same line again.
3. Run `git diff --stat origin/<base>...HEAD`, with three dots. With two dots it
   also shows the later commits of the base. It must show no file of the lower
   package.
4. Start `<upper id>:close` without `--stacked`.

Never rebase a stacked branch: a rebase signs the commits of another identity as
the user.

## Order between repos

For a change of a wire format or a library, write this order in the ledger when
you merge the change that sets the order. The order also binds the deploy.

1. The library or the server that accepts both forms.
2. The clients that send the new form.
3. The pin or the bump.
4. The removal of the old form, after the user agreed.

## Records

`land.ts` logs each merge. Add by hand only decisions, follow-ups and deploy
orders, with the time from `date -u`.

After you check a delivery that `plan.ts audit` names, run
`plan.ts done <repo#n> <id> ...`.

In zsh, write `"${C}:refs/heads/x"`: `"$C:refs"` applies the modifier `:r`, and
the push fails like a network fault.

## The end

A swarm is done when `plan.ts next` prints only packages that wait for the user,
and:

- `plan.ts audit` finds no delivery without a record. Read each line: a body can
  name a package that it did not deliver.
- The last run on each base branch is green on its newest commit.
- `agents.ts now` prints nothing, and `ps` shows no process of the swarm.
- The scratch databases, RAM disks and worktrees do not exist, and
  `worktree.ts trash 0` ran.
- Each follow-up in the ledger has an owner, and the user has the list of what
  waits for them.
