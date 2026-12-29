# Rebase a stack

## Change a lower layer

Make the change in the layer that owns the code:

```bash
gh stack checkout <branch>
# edit and commit
gh stack rebase --upstack
gh stack push
```

Exit code 3 is a conflict. Resolve the files that the output names, `git add`
them, then run `gh stack rebase --continue`. To restore each branch instead,
run `gh stack rebase --abort`.

## Follow main

This command fetches, rebases each layer and pushes:

```bash
gh stack sync
```

- **Exit code 3:** a conflict, with all branches unchanged. Run
  `gh stack rebase` and resolve it there.
- **"Sync aborted" with exit code 0:** the local stack and GitHub's differ, and
  nothing changed. Read both stacks, then ask the user which one to keep.

## After each rebase

Check that each commit is still signed:

```bash
git log --format='%h %G? %s' origin/main..<top branch>
```

Do not use GitHub's "Rebase stack" button: it may not sign the commits.
