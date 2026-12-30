# @skills/common/process

The start of other programs. None of them can wait for a person.

| File | Use |
| --- | --- |
| `index.ts` | the barrel: import only from here |
| `run.ts` | a program with a limit of time; after it the exit code is 124 |
| `git.ts` | the git commands that more than one script runs |
| `gh.ts` | calls of `gh` and their JSON; `GhFault` for no good answer |
