# Tests of the deps scripts

Run `bun test` in the folder above. The tests write only below a temporary
folder and use no network.

| File | Use |
| --- | --- |
| `options/options.spec.ts` | the options of the command |
| `merge/state.spec.ts` | the state of a pull request and its checks |
| `merge/merge-loop.spec.ts` | runs the script and compares its outcome |
| `merge/__snapshots__/` | the stored outcomes; `<time>` is the clock time |

The stand-in for `gh` comes from `@skills/common/testing`.

`CI=1 bun test` refuses a case without a stored result. After an intended
change, run `bun test -u` to store the results again, and read the diff.
