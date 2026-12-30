# Tests of merge-loop

Run `bun test` in the folder above. The tests write only below a temporary
folder and use no network.

- `merge-loop.test.ts`: the options, and the state of the checks.
- `merge-loop.cases.test.ts`: runs the script and compares its exit code,
  output and calls of `gh` with a stored result.
- `fake-gh.ts`: a stand-in for `gh` that gives prepared answers.
- `__snapshots__/`: the stored results. The mark `<time>` replaces the clock
  time.

`CI=1 bun test` refuses a case without a stored result. After an intended
change, run `bun test -u` to store the results again, and read the diff.
