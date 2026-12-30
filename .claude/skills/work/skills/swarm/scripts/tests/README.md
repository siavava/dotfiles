# Tests of the swarm scripts

Each test writes only below a temporary folder. No test uses the network or
a real repository. One test asks the real `gh` for its version.

| Folder | Use |
| --- | --- |
| `<module>/` | the tests of `src/<module>/` |
| `run-template/` | the stages of the workflow |
| `scenario/` | all scripts together |
| `support/` | the parts that the tests of more than one module use |

## Kinds of test

- `<module>/functions.spec.ts`, and a file with the name of a source file:
  functions, called directly. Use this kind for the rows of a rule: limits,
  forms of a number, words that match.
- `<module>/script.spec.ts`: a script on a small world. The exit code, the
  output and the files that it leaves must agree with
  `<module>/expected/script.json`. Use this kind for a refusal, a guard or a
  fault that the scenario does not reach. `pr/` has one such file for each part
  of the script (`pr/ci.spec.ts` and `pr/expected/ci.json`).
- `scenario/scenario.spec.ts`: all scripts together, from the first
  configuration to the last cleanup.
- `scenario/more.spec.ts`: scripts that get a broken answer from another script.
  Each group has a world of its own.
- `run-template/stages.spec.ts`: the stages of the workflow, with stand-ins for
  the agents. `run-template/player.ts` holds the checks, and the scenario does
  the same checks on a run file that `make-run.ts` wrote.

Before you add a test, look if one of the other kinds proves the behaviour.
Always keep the tests of a guard around a deletion, a merge, a push, a
signature, the word of the user and an agent at work.

## Recorded values

`support/expected.ts` compares the results. To record a file again, set
`RECORD_EXPECTED=1` and run all its tests. `support/marks.ts` replaces hashes,
times and folders with marks, so a record is equal on each computer.

## The stand-in for gh

`installGh(bin, 'pulls')` of `@skills/common/testing` puts the stand-in on
`PATH`. It answers from `prs.json`, writes down each call, and does a squash
merge in the bare repository of the test. It can fail for one kind of call. A
call that it does not know ends with exit code 9.

## The scenario

The files `scenario/01-config.ts` to `06-cleanup.ts` run in this order in one
world (`scenario/world.ts`): a bare origin, a clone, a configuration, packages
and signed commits. Each case starts from what the cases before it left. `check`
registers a case: a name, an exit code, a pattern for the output and a command.
`step` does work before the next case.

Because the cases share the world, `bun test -t <name>` does not work there. Run
the whole file.
