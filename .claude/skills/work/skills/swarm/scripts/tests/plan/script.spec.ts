import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, symlinkSync } from 'node:fs'

import { removeFolder } from '@skills/common/testing'

import {
  asLines,
  changesAsLines,
  changesOf,
  Expected,
  markPaths,
} from '../support/expected.ts'
import { folder, GROUPS, PACKAGES, root, RUN, TWO_REPOS } from './cases.ts'
import { LEDGER, NEW, runSide, type Files, type Result } from './world.ts'

const expected = new Expected('plan')

afterAll(() => {
  removeFolder(folder)
  expected.finish()
})

interface Options {
  env?: Record<string, string>
  /** The error has a stack, which is not equal for each version of bun. */
  crash?: boolean
}

/** Runs plan.ts and compares what it prints and writes with the record. */
function check(name: string, args: string[], files: Files, options: Options = {}): Result {
  const result = runSide(root, [NEW, ...args], files, options.env ?? {})
  const { code, stdout, stderr, before } = result

  if (options.crash) {
    expect(stderr).not.toBe('')
  }

  expected.check(name, {
    args: args.map(text => markPaths(text, root)),
    code,
    stdout: asLines(markPaths(stdout, root)),
    stderr: options.crash ? '<stack>' : asLines(markPaths(stderr, root)),
    files: changesAsLines(changesOf(before, result.files), root),
  })
  removeFolder(root)
  return result
}

describe('plan.ts', () => {
  for (const [group, cases] of Object.entries(GROUPS)) {
    test.each(cases.map(row => [row[0], row] as const))(
      '%s',
      (name, [, args, files, code, crash]) => {
        const options = { crash: crash === 'crash' }
        expect(check(`${group}: ${name}`, args, files, options).code).toBe(code)
      },
      30_000,
    )
  }

  test('audit gives one error that names each repository with a fault', () => {
    const more = {
      'answers/api.err': 'same',
      'answers/api.code': '1',
      'answers/web.err': 'same',
      'answers/web.code': '1',
    }
    const { code, stderr } = check(
      'audit gives one error that names each repository with a fault',
      ['audit'],
      { ...TWO_REPOS, more },
    )
    expect(code).toBe(2)
    expect(stderr).toBe(
      'config: no list of merged pull requests for '
        + 'api (gh pr list failed with exit code 1: same), '
        + 'web (gh pr list failed with exit code 1: same)\n',
    )
  })

  test('restore names the line of a broken answer', () => {
    const name = 'restore names the line of a broken answer'
    const line = '- 2026-01-02 03:04 answer "USER:flip": "a"b"'
    const files = { packages: PACKAGES, ledger: `${LEDGER}text\u2028text\n${line}\r\n` }
    const { code, stderr } = check(name, ['restore'], files)

    expect(code).toBe(2)
    expect(stderr).toBe(
      `config: line 4 of the ledger ${root}/notes/OPERATOR.md is a broken answer. `
        + `Correct it, then run plan.ts restore again: ${line}\n`,
    )
  })

  test('audit with no gh', () => {
    const bun = `${folder}/only`
    mkdirSync(bun)
    symlinkSync(process.execPath, `${bun}/bun`)

    const { code } = check('audit with no gh', ['audit'], { packages: PACKAGES }, {
      env: { PATH: `${bun}:/usr/bin:/bin` },
    })
    expect(code).toBe(2)
  })

  test('restore finds a delivery that a person recorded', () => {
    const name = 'restore finds a delivery that a person recorded'
    const ledger = 'notes/OPERATOR.md'
    const run = (args: string[], text: string): Result['files'] =>
      check(name, args, { packages: PACKAGES, ledger: text }).files

    const written = run(['done', 'api#12', 'A2', 'A1'], LEDGER)[ledger]!
    expect(written).toBe(`${LEDGER}- <time> delivered api#12: [A2 A1]\n`)

    const lost = written.replace('<time>', '2026-01-02 03:05')
    expect(JSON.parse(run(['restore'], lost)['notes/state/state.json']!).merged)
      .toEqual({ A1: 'api#12', A2: 'api#12' })
  })

  test('the files after a start, a delivery and an answer', () => {
    const name = 'the files after a start, a delivery and an answer'
    const show = (args: string[], files: Files): Result['files'] =>
      check(name, args, { packages: PACKAGES, ...files }).files

    const started = show(['launched', 'wf_one', `${root}/run.js`], { more: { 'run.js': RUN } })
    expect(started['notes/state/runs.txt']).toBe('wf_one\n')
    expect(started['notes/state/state.json']).toBe(
      '{\n "launched": {\n  "A1": "wf_one",\n  "A3": "wf_one"\n },\n'
      + ' "merged": {},\n "slots": {\n  "wf_one": 2\n }\n}',
    )

    expect(show(['done', 'solo:wf_one', 'P1'], {})['notes/OPERATOR.md'])
      .toBe(`${LEDGER}- <time> delivered solo:wf_one: [P1]\n`)
    expect(show(['answer', 'USER:flip', 'oui, é'], {})['notes/OPERATOR.md'])
      .toBe(`${LEDGER}- <time> answer "USER:flip": "oui, \\u00e9"\n`)
  })
})
