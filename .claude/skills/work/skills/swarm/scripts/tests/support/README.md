# Support of the tests

The parts that the tests of more than one module use. Tests import each file
directly, so there is no barrel.

| File | Use |
| --- | --- |
| `fixture.ts` | a good configuration and a good workflow run |
| `expected.ts` | compares results with a recorded file |
| `marks.ts` | replaces hashes, times and folders with marks |
| `session.ts` | a session with the transcripts of its agents |
| `session-cases.ts` | runs a script on a session, for `agents` and `make-run` |
| `git-world.ts` | a throwaway swarm, for `worktree`, `join` and `land` |
| `git-cases.ts` | runs a script on that swarm and compares the result |
