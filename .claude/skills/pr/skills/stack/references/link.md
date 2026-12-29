# Link existing PRs

Each PR must already have the branch below it as its base. List the PRs from
the bottom up. This call changes no branch and pushes nothing:

```bash
gh api -X POST repos/{owner}/{repo}/stacks \
  -F 'pull_requests[]=<bottom>' -F 'pull_requests[]=<next>'
```

- **Add a PR on top of stack `<s>`:** send the same body to
  `repos/{owner}/{repo}/stacks/<s>/add`.
- **Dissolve a stack:** `POST` to `repos/{owner}/{repo}/stacks/<s>/unstack`.
  The PRs stay open.
