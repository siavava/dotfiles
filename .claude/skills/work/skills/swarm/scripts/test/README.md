# Tests of the swarm scripts

Each test writes only below a temporary folder. No test uses the network or
a real repository. One test asks the real `gh` for its version.

## Kinds of test

- `<name>.test.ts`: functions of `lib/`, called directly. Use this kind for the
  rows of a rule: limits, forms of a number, words that match.
- `<name>.cases.test.ts`: a script on a small world. The exit code, the output
  and the files that it leaves must agree with `expected/<name>.json`. Use this
  kind for a refusal, a guard or a fault that the scenario does not reach.
- `scenario.test.ts`: all scripts together, from the first configuration to the
  last cleanup.
- `scenario/more.test.ts`: scripts that get a broken answer from another script.
  Each group has a world of its own.
- `run-template.test.ts`: the stages of the workflow, with stand-ins for the
  agents. `template-player.ts` holds the checks, and the scenario does the same
  checks on a run file that `make-run.ts` wrote.

Before you add a test, look if one of the other kinds proves the behaviour.
Always keep the tests of a guard around a deletion, a merge, a push, a
signature, the word of the user and an agent at work.

## Recorded values

`json-expected.ts` compares the results. To record a file again, set
`RECORD_EXPECTED=1` and run all its tests. `worktree-marks.ts` replaces hashes,
times and folders with marks, so a record is equal on each computer.

## The stand-in for gh

- `fake-gh.ts`: answers from `prs.json` and does a squash merge in the bare
  repository of the test. A call that it does not know ends with exit code 9.
- `pr-fake-gh.ts`: only reads. It can fail for one kind of call, and it writes
  down each call. The tests of `pr.ts` use it.

A test copies the file to a folder on `PATH` with the name `gh`.

## The scenario

The files `scenario/01-config.ts` to `06-cleanup.ts` run in this order in one
world (`scenario/world.ts`): a bare origin, a clone, a configuration, packages
and signed commits. Each case starts from what the cases before it left. `check`
registers a case: a name, an exit code, a pattern for the output and a command.
`step` does work before the next case.

Because the cases share the world, `bun test -t <name>` does not work there. Run
the whole file.
