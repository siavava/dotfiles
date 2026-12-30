# Tests of the operator scripts

Run `bun test` in the folder above. The tests write only below a temporary
folder and use no network. They need `git`, `ssh-keygen` and `mkfifo`.

| File | Use |
| --- | --- |
| `sandbox/` | the temporary folder, the run of a script, and the check of its outcome |
| `check-branch/check-branch.spec.ts` | runs `check-branch.ts` and compares its outcome |
| `check-branch/rules.spec.ts` | the rules for commits and processes |
| `cloc/cloc-refresh.spec.ts` | runs `cloc-refresh.ts` and compares its outcome |
| `files-block/files-block.spec.ts` | runs `files-block.ts` and compares its outcome |
| `ledger/ledger.spec.ts` | runs `ledger.ts` and compares its outcome |
| `ledger/cell.spec.ts` | the session cell and its handle |
| `link-refs/link-refs.spec.ts` | runs `link-refs.ts` and compares its outcome |
| `merge-train/merge-train.spec.ts` | runs `merge-train.ts` and compares its outcome |
| `merge-train/state.spec.ts` | the state of a pull request and its checks |
| `stall/stall.spec.ts` | runs `stall.ts` and compares its outcome |
| `stall/check.spec.ts` | the limits and ages of a stall |
| `unpushed/unpushed.spec.ts` | runs `unpushed.ts` and compares its outcome |
| `paths/paths.spec.ts` | short and relative paths |
| `<module>/__snapshots__/` | the stored outcomes |

An outcome is the exit code, the output and the changed files. In a stored one,
a mark such as `<root>`, `<sha>`, `<time>` or `<age>` replaces a value that
changes between runs.

The stand-in for `gh`, the temporary folders and the signing key come from
`@skills/common/testing`.

`CI=1 bun test` refuses a case without a stored result. After an intended
change, run `bun test -u` to store the results again, and read the diff.
