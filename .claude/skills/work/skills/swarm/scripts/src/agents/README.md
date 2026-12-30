# agents

The agents of the runs, from their transcripts.

| File | Use |
| --- | --- |
| `index.ts` | the barrel |
| `answer.ts` | asks `agents.ts on` if an agent works in a worktree |
| `end.ts` | the end of a run or of one agent |
| `files.ts` | reads and writes the files, also for `make-run` |
| `prompt.ts` | the saved briefs of the packages |
| `runs.ts` | the workflow runs of a session and their agents |
| `show.ts` | the texts that show the running agents |
| `text.ts` | the values of a transcript as text |

Only exit code 1 together with the text of `agents.ts on` is a "no". Ask with
`noAgentWorks` or `askAgents` before each removal.
