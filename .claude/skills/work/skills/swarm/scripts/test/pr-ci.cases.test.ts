import { expect, test } from 'bun:test'

import { Cases, check, GOOD_PROOF, type Case } from './pr-cases.ts'

const cases = new Cases('ci')

const CI: Case[] = [
  {
    name: 'ci',
    args: ['ci'],
    code: 0,
    has: [
      'MERGEABLE ok=1 run=1 failed: [e2e: cancelled] [odd: null] not-started: [unit a]\n',
      'failed: none',
    ],
    set: cases.one({
      check_runs: [
        check(11, 'lint', 'success'),
        check(20, 'unit a', 'failure'),
        check(23, 'e2e', 'cancelled'),
        check(24, 'odd', null),
        check(25, 'skip', 'skipped'),
        check(26, 'slow', null, 'in_progress'),
      ],
    }),
  },
  {
    name: 'ci: no jobs',
    args: ['ci'],
    code: 0,
    has: ['[unit: failure]'],
    set: () => {
      cases.proof(GOOD_PROOF)()
      cases.broken('actions/jobs')()
    },
  },
  {
    name: 'ci: no checks',
    args: ['ci'],
    code: 0,
    has: ['api#1 one: no answer from GitHub'],
    set: cases.broken('check-runs'),
  },
  {
    name: 'ci: no answer',
    args: ['ci'],
    code: 1,
    has: ['HTTP 502'],
    set: cases.broken('pr list'),
  },
]

cases.describe('the other commands', CI)

test('ci lists more than 30 pull requests of one repository', () => {
  const { swarm } = cases
  swarm.reset()
  swarm.pulls(pulls => {
    for (let number = 100; number < 130; number++) {
      pulls[number] = { ...pulls['1']!, number }
    }
  })

  const { code, stdout } = swarm.run('pr.ts', ['ci'])
  expect(code).toBe(0)
  expect(stdout.trimEnd().split('\n')).toHaveLength(33)
}, 60_000)
