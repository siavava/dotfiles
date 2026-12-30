# Tests of the operator scripts

Run `bun test` in the folder above. The tests write only below a temporary
folder and use no network. They need `git`, `ssh-keygen` and `mkfifo`.

- `<name>.cases.test.ts`: runs the script `<name>.ts` and compares its exit
  code, output and files with a stored result.
- `checks.test.ts`: the rules of `check-branch` and `merge-train`.
- `ledger.test.ts`: the limits and ages of a stall, and the session cell.
- `spawn.test.ts`: child processes and time limits.
- `text.test.ts`: whitespace, paths and the locale.
- `support.ts`: the temporary folder, and the check of a stored result.
- `outcome-text.ts`: makes the text of a stored result.
- `fake-gh.ts`: a stand-in for `gh` that gives prepared answers.
- `__snapshots__/`: the stored results. A mark such as `<root>`, `<sha>`,
  `<time>` or `<age>` replaces a value that changes between runs.

`CI=1 bun test` refuses a case without a stored result. After an intended
change, run `bun test -u` to store the results again, and read the diff.
