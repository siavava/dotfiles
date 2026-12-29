# Link existing pull requests

Each pull request must already have the branch below it as its base. List them
from the bottom up. This changes no branch and pushes nothing:

```bash
gh api -X POST repos/{owner}/{repo}/stacks \
  -F 'pull_requests[]=<bottom>' -F 'pull_requests[]=<next>'
```

- **Add one on top of stack `<s>`:** send the same body to
  `repos/{owner}/{repo}/stacks/<s>/add`.
- **Dissolve a stack:** `POST` to `repos/{owner}/{repo}/stacks/<s>/unstack`.
  The pull requests stay open.
