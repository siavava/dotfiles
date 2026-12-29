---
name: resign
description: Re-sign unsigned commits on the current branch. Use it when a history rewrite (rebase, filter-branch, /git:describe) removed their GPG or SSH signatures. Triggers - "/git:resign", "/resign", "re-sign the commits", "unsigned commits".
---

# Re-sign commits

Sign the unsigned commits on the current branch again. The usual cause is a
history rewrite (`git rebase`, `git filter-branch`, `git commit-tree`,
`git:describe`) that removed their GPG or SSH signatures. In
`git log --format='%h %G? %s'`, `N` means unsigned and `G` means a good
signature.

## Steps

1. Check that signing is configured: `git config --get commit.gpgsign`, and
   `user.signingkey` / `gpg.format`. If signing is not configured, stop and
   tell the user.
2. Choose `<base>`: the merge-base with upstream (`@{upstream}`), or a base that
   the user names. Do not re-sign commits outside the branch's own work.
3. Show the signature state of the range:
   `git log --format='%h %G? %s' <base>..HEAD`.
4. Replay the range with signing on:
   `GIT_SEQUENCE_EDITOR=true git rebase -f --gpg-sign <base>`.
   `-f` creates the commits again even when the branch is already linear and up
   to date.
5. Check that every commit in the range shows `G`:
   `git log --format='%G?' <base>..HEAD | sort | uniq -c`.

## Hard rules

- The rebase rewrites history, so every commit in the range gets a new hash.
  If the range was already pushed, the re-signed commits require a force-push.
  Use `--force-with-lease`, and only when the user explicitly asked to push.
  Do not push on your own.
- Signing may prompt for a passphrase. If the passphrase is not cached (for
  example, in `gpg-agent`), the rebase can stall or fail with no tty. Tell the
  user plainly if that happens. Do not hang silently.
- Submodules sign independently. A rewrite of the superproject does not remove
  the signatures of a submodule's own commits.

## Report

Show the `%G?` counts before and after, and say whether the whole range is `G`.
If a push is needed, say so and wait for an explicit `/git:push`.
