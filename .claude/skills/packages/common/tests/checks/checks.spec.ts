import { expect, test } from 'bun:test'

import {
  checkLabel,
  checkState,
  countChecks,
  newestChecks,
  type CheckResult,
} from '../../src/checks/index.ts'

const EARLY = '2030-01-01T00:00:00Z'
const LATE = '2030-01-01T01:00:00Z'

/** The results of each state, in the forms of both lists of GitHub. */
const STATES: Record<string, CheckResult[]> = {
  green: [
    { conclusion: 'SUCCESS' },
    { conclusion: 'success', status: 'completed' },
    { conclusion: 'SKIPPED' },
    { conclusion: 'NEUTRAL' },
    { context: 'error', state: 'SUCCESS' },
    { conclusion: null, state: 'SUCCESS' },
  ],
  red: [
    { conclusion: 'FAILURE' },
    { conclusion: 'CANCELLED' },
    { conclusion: 'TIMED_OUT' },
    { conclusion: 'ACTION_REQUIRED' },
    { conclusion: 'STARTUP_FAILURE' },
    { conclusion: 'STALE' },
    { conclusion: 'A_NEW_WORD' },
    { context: 'success', state: 'FAILURE' },
    { state: 'ERROR' },
  ],
  pending: [
    { conclusion: '', status: 'IN_PROGRESS' },
    { conclusion: '', state: 'SUCCESS' },
    { conclusion: null, status: 'COMPLETED' },
    { state: 'PENDING' },
    { state: 'EXPECTED' },
    { state: 'A_NEW_WORD' },
    {},
  ],
}

test.each(Object.entries(STATES))('%s', (state, checks) => {
  expect(checks.map(checkState)).toEqual(checks.map(() => state as never))
})

test('the counts of results with no name', () => {
  expect(countChecks(Object.values(STATES).flat()))
    .toEqual({ ok: 4, skipped: 2, pending: 7, red: 9, total: 22 })
})

const green = { name: 'a', conclusion: 'SUCCESS' }
const red = { name: 'a', conclusion: 'FAILURE' }

test.each<[string, CheckResult[], string]>([
  [
    'a green rerun',
    [{ ...red, startedAt: EARLY }, { ...green, startedAt: LATE }],
    'green',
  ],
  [
    'the order does not count',
    [{ ...green, startedAt: LATE }, { ...red, startedAt: EARLY }],
    'green',
  ],
  [
    'a red rerun',
    [{ ...green, startedAt: EARLY }, { ...red, startedAt: LATE }],
    'red',
  ],
  [
    'the same start',
    [{ ...red, startedAt: EARLY }, { ...green, startedAt: EARLY }],
    'red',
  ],
  [
    'the start of the REST API',
    [{ ...red, started_at: EARLY }, { ...green, started_at: LATE }],
    'green',
  ],
  [
    'a rerun that waits',
    [{ ...green, startedAt: LATE }, { name: 'a', status: 'QUEUED' }],
    'pending',
  ],
  ['a rerun with the year 1', [
    { ...green, startedAt: LATE },
    { name: 'a', conclusion: '', startedAt: '0001-01-01T00:00:00Z' },
  ], 'pending'],
  ['a commit status', [
    { context: 'a', state: 'FAILURE', startedAt: EARLY },
    { context: 'a', state: 'SUCCESS', startedAt: LATE },
  ], 'green'],
])('the newest result counts: %s', (_, checks, state) => {
  const newest = newestChecks(checks)
  expect(newest.map(checkState)).toEqual([state as never])
  expect(countChecks(checks).total).toBe(1)
})

test('the label of a check', () => {
  expect([red, { state: 'pending' }, { conclusion: '', status: 'QUEUED' }, {}].map(checkLabel))
    .toEqual(['FAILURE', 'PENDING', 'QUEUED', 'PENDING'])
})
