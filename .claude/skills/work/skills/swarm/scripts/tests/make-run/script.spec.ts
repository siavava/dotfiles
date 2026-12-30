import { afterAll, describe, expect } from 'bun:test'
import { mkdirSync, rmSync } from 'node:fs'

import type { Ended } from '@skills/common/testing'

import { Recorder, type CheckOptions } from '../support/session-cases.ts'
import { ended, Session, started } from '../support/session.ts'

const session = new Session()
const recorder = new Recorder('make-run', session)
const { root, notes } = session
/** The run file is below the notes, so the recorder reads it. */
const OUT = `${notes}/run.js`

afterAll(() => {
  session.remove()
  recorder.finish()
})

const PACKAGES = {
  A1: { slug: 'one', needs: [], owns: ['src/one/**'], hours: 2 },
  A2: { slug: 'two', needs: ['A1'] },
  A3: { slug: 'three', needs: [], kind: 'refactor', light: true },
  A4: { slug: 'four', needs: ['A2', 'USER:flip'] },
  A5: { slug: 'five', needs: ['W1'] },
  A6: { slug: 'six', needs: ['USER:flip'] },
  A7: { slug: 'seven', needs: ['A8'] },
  A8: { slug: 'eight' },
  A9: { slug: 'nine' },
  P1: { slug: 'measure', needs: [], kind: 'solo' },
  W1: { slug: 'site', repo: 'web' },
  X1: { slug: 'gone', repo: 'none' },
}

const STATE = {
  launched: { A3: 'wf_one', A9: 'wf_one' },
  merged: { A8: 'api#8' },
  slots: { wf_one: 2, wf_other: 4 },
}

function build(): void {
  const packages = Object.fromEntries(Object.entries(PACKAGES).map(
    ([name, item]) => [name, { repo: 'api', ...item }],
  ))

  for (const [name, { repo, slug }] of Object.entries(packages)) {
    session.put(`notes/scopes/${name}.txt`, 'scope')
    mkdirSync(`${root}/wt/${slug}/${repo}/.git`, { recursive: true })
  }

  rmSync(`${notes}/scopes/A7.txt`)
  rmSync(`${root}/wt/eight`, { recursive: true })
  session.put('notes/packages.json', packages)
  session.put('notes/state/state.json', STATE)

  const web = {
    ...session.config.repos.api,
    gh: 'example-org/web',
    heavy: false,
    push: 'ask',
    no_ci: true,
    prepare: ['bun install', '--frozen "é" \\ $1'],
  }
  session.config.repos.web = web
  session.put('notes/swarm.json', { ...session.config, never: 'line\u2028\u0001\u007f\t' })

  session.lines('wf_one/journal.jsonl', [
    started('a', 'close A1'),
    ended('a'),
    started('b', 'build A9'),
  ])
  session.lines('wf_one/agent-a.jsonl', [session.brief('Close with findings', 'one')])
  session.lines('wf_one/agent-b.jsonl', [session.brief('Build', 'nine')])
}

build()

function makeRun(args: string[], options?: CheckOptions): Ended {
  return recorder.run(args, options)
}

/** Checks a fault with exit code 2 that names its reason. */
function refused(text: string, ...args: string[]): void {
  const result = makeRun(args)
  expect(result.code).toBe(2)
  expect(result.stderr).toContain(text)
}

describe('make-run.ts', () => {
  recorder.test('writes the run file', () => {
    for (const args of [
      [OUT, 'A1'],
      [OUT, 'A1:build:light'],
      [OUT, 'A1:close'],
      ['--slots', '1', OUT, 'A1', 'A3:build', 'W1', 'P1:build'],
      [OUT, 'A3:review', 'P1', 'W1'],
      ['--no-brief', OUT, 'A3:close', 'A1:review'],
      ['--slots', '0', OUT, 'P1:build'],
      ['--stacked', OUT, 'A2'],
      ['--word', 'push "it" é', OUT, 'W1', 'A1'],
      [OUT, 'W1'],
    ]) {
      expect(makeRun(args).code).toBe(0)
    }
  })

  recorder.test('refuses a package that cannot start', () => {
    refused('is not a package with valid', OUT, 'A1:else')
    refused('is not a package with valid', OUT, 'toString')
    refused('A2 waits for A1', OUT, 'A2')
    refused('A8 is merged as api#8', OUT, 'A8')
    refused('A7 has no scope file', OUT, 'A7')
    refused('A3 was launched', OUT, 'A3')
    refused('only the stage build', OUT, 'P1:close')
    refused('no brief with the findings', OUT, 'A3:close')
    refused('two times', OUT, 'A1', 'A1:light')
    refused('an agent has this worktree: build A9', OUT, 'A9:build')

    // A silent run that nobody listed: the agent can still be at work.
    session.age('wf_one', 45)
    refused('an agent has this worktree: build A9', OUT, 'A9:build')
    build()
  })

  recorder.test('refuses a stack on no package, a gate or another repository', () => {
    refused('It waits for nothing', '--stacked', OUT, 'A1')
    refused('It waits for A2, USER:flip', '--stacked', OUT, 'A4')
    refused('It waits for USER:flip', '--stacked', OUT, 'A6')
    refused('W1 is in another repository', '--stacked', OUT, 'A5')
  })

  recorder.test('refuses slots that are not free', () => {
    refused('1 slots are free', '--slots', '2', OUT, 'A1')
    refused('invalid int value', '--slots', '-1', OUT, 'A1')
  })

  recorder.test('shows the usage for wrong arguments', () => {
    for (const args of [
      [],
      ['-h'],
    ]) {
      expect(makeRun(args).code).toBe(2)
    }
  })

  recorder.test('refuses faults of the files', () => {
    session.put('notes/swarm.json', { ...session.config, min_free_gib: 10_000_000 })
    refused('the floor is 10000000', OUT, 'A1')
    session.put('notes/swarm.json', { ...session.config, worktrees: `${root}/none` })
    refused('A1 has no worktree', OUT, 'A1')
    build()

    session.put('notes/state/runs.txt', 'wf_gone\n')
    refused('the agents are not known: no transcripts of wf_gone', OUT, 'A1')
    rmSync(`${notes}/state/runs.txt`)

    session.put('notes/packages.json', '{"A1": ')
    refused('Expecting value', OUT, 'A1')
    rmSync(`${notes}/packages.json`)
    refused('No such file', OUT, 'A1')
    build()

    expect(makeRun([], { env: { SWARM_CONFIG: undefined } }).code).toBe(2)
  })

  recorder.test('refuses a lost or broken state', () => {
    session.put('notes/state/state.json', '{')
    refused('state.json is broken', OUT, 'A1')
    rmSync(`${notes}/state/state.json`)
    expect(makeRun([OUT, 'A1']).code).toBe(0)
    session.put('notes/state/runs.txt', 'wf_one\n')
    refused('runs.txt shows an earlier start. Run plan.ts restore', OUT, 'A1')
    rmSync(`${notes}/state/runs.txt`)
    session.put('notes/OPERATOR.md', '- 2026-01-01 10:00 merged api#1 abc: [A1]\n')
    refused('is lost, and the ledger holds merges', OUT, 'A1')
    rmSync(`${notes}/OPERATOR.md`)
    refused('OPERATOR.md does not exist', OUT, 'A1')
    session.put('notes/OPERATOR.md', '# Operator ledger\n')
    build()
  })

  recorder.test('ends with 1 for a fault that no check expects', () => {
    const free: CheckOptions = { stderr: 'free' }
    expect(makeRun([`${root}/none/run.js`, 'A1'], free).code).toBe(1)
    expect(makeRun([OUT, 'X1'], free).code).toBe(1)
    session.put('notes/swarm.json', { ...session.config, disk_path: '/no/such' })
    expect(makeRun([OUT, 'A1'], free).code).toBe(1)
    session.put('notes/swarm.json', { ...session.config, ledger: `${root}/none/x` })
    expect(makeRun(['--word', 'x', OUT, 'A1'], free).code).toBe(1)
    build()
  })
})
