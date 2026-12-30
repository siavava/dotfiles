# config

The configuration that `SWARM_CONFIG` names, and its patterns.

| File | Use |
| --- | --- |
| `index.ts` | the barrel |
| `load.ts` | reads the file, adds the defaults, and stops at a fault |
| `check.ts` | paths that do not exist, and prompt texts that hold a password |
| `pattern.ts` | compiles the `*_re` fields of the configuration |
| `safe-path.ts` | a path of the configuration that a script can use |

`loadConfig` writes nothing. `openConfig` also makes the scratch, state and
worktrees folders. `useRepo` returns one repository and makes the folder of its
squash messages.

Users write the patterns for jq and `grep -E`, and the header of `pattern.ts`
lists what it translates. Always use `patternOf`, never `new RegExp(config.…)`.
