import { expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { text } from 'node:stream/consumers'

import { SCRIPTS } from '#sibling'

import { workflowRun } from '../support/fixture.ts'
import { Cases, type Case } from './cases.ts'

const cases = new Cases('watch')
const { swarm } = cases
const WATCH = ['watch', '0']

const CASES: Case[] = [
  {
    name: 'watch: all reasons',
    args: WATCH,
    code: 0,
    has: [
      'NOT READY\n- api#1 one: draft, conflict, 1 red, 1 checks run, '
        + 'checks 2 of 3, asks to wait: Hold it',
      '- api#2 two: mergeable not known',
    ],
    set: () => {
      swarm.config(config => {
        config.repos.api.min_checks = 3
      })
      swarm.pulls(pulls => {
        Object.assign(pulls['1']!, {
          isDraft: true,
          mergeable: 'CONFLICTING',
          statusCheckRollup: [{ conclusion: 'FAILURE' }, { state: 'PENDING' }],
          body: 'Hold it. \n\nMore.',
        })
        pulls['2']!.mergeable = 'UNKNOWN'
        pulls['5']!.statusCheckRollup.push({ conclusion: 'SKIPPED' })
      })
    },
  },
  {
    name: 'watch: other reasons, and a stranger',
    args: WATCH,
    code: 1,
    has: [
      'none ready at the deadline\nNOT READY\n- api#1 one: no squash message\n',
      '- api#2 two: the closer waits for: the server\n',
      '- api#5 five: a workflow run did not end: CI \n',
    ],
    set: () => {
      swarm.drop('notes/state/msgs/api/1.body')
      swarm.message('2.waits', 'the server\nx\n')
      swarm.pulls(pulls => {
        pulls['5']!.runs = [workflowRun({ status: 'queued', conclusion: null })]
        pulls['7'] = { ...pulls['1']!, number: 7, headRefName: 'stranger' }
      })
    },
  },
  {
    name: 'watch: nothing open',
    args: WATCH,
    code: 1,
    set: () => swarm.write('gh/prs.json', '[]'),
  },
  {
    name: 'watch: no answer',
    args: WATCH,
    code: 1,
    has: ['- api: no answer from GitHub'],
    set: cases.broken('pr list'),
  },
]

cases.describe('the other commands', CASES)

test('a pause that is no number of seconds stops watch', () => {
  swarm.reset()
  swarm.config(config => {
    config.repos.api.min_checks = 9
  })

  for (const POLL_SECONDS of ['x', '-1', ' ']) {
    const { code, stderr } = swarm.run('pr.ts', ['watch', '1'], { POLL_SECONDS })
    expect(code).toBe(2)
    expect(stderr).toBe(`config: POLL_SECONDS is not a number of seconds: ${POLL_SECONDS}\n`)
  }
}, 60_000)

/** Waits until watch looked at GitHub this number of times. */
async function looks(count: number): Promise<void> {
  const deadline = Date.now() + 30_000

  while (swarm.calls().filter(call => call.startsWith('pr list')).length < count) {
    if (Date.now() > deadline) {
      throw new Error(`watch did not look ${count} times`)
    }

    await Bun.sleep(50)
  }
}

test('watch waits, reads the configuration again and then ends', async () => {
  swarm.reset()
  swarm.config(config => {
    config.repos.api.min_checks = 9
  })

  const child = spawn(`${SCRIPTS}/pr.ts`, ['watch', '1'], {
    env: { ...process.env, ...swarm.env } as NodeJS.ProcessEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 50_000,
  })
  const ended = Promise.all([text(child.stdout), text(child.stderr), once(child, 'close')])

  await looks(2)
  swarm.config(config => {
    config.repos.api.min_checks = 2
  })

  const [stdout, stderr, [code]] = await ended
  expect(stdout).toStartWith('READY\napi#1 one checks=2\n')
  cases.checkEnded('watch waits', { code, stdout, stderr })
}, 60_000)
