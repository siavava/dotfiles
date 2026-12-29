# Rebase a stack

## Change a lower layer

Make the change in the layer that owns the code:

```bash
gh stack checkout <branch>
# edit and commit
gh stack rebase --upstack
gh stack push
```

Exit code 3 is a conflict. Resolve and `git add` the files it names, then run
`gh stack rebase --continue`. `gh stack rebase --abort` restores each branch.

## Follow main

This fetches, rebases each layer and pushes:

```bash
gh stack sync
```

- **Exit code 3:** a conflict, with all branches unchanged. Run
  `gh stack rebase` and resolve it there.
- **"Sync aborted" with exit code 0:** the local stack and GitHub's differ, and
  nothing changed. Read both, then ask which one to keep.

## After each rebase

Check that each commit is still signed:

```bash
git log --format='%h %G? %s' origin/main..<top branch>
```

Do not use GitHub's "Rebase stack" button: it may not sign the commits.
