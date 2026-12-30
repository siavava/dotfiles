import { expect, test } from 'bun:test'

import { isGreen, isRed, stateOf, triesPerLine } from '#merge'

test('the results have the order of the required checks', () => {
  const statusCheckRollup = [
    { name: 'b', conclusion: '' },
    { name: 'other', conclusion: 'FAILURE' },
    { context: 'a', state: 'ERROR' },
  ]
  const answer = {
    state: 'OPEN',
    mergeable: 'UNKNOWN',
    headRefOid: '0123456789',
  }
  expect(stateOf({ ...answer, statusCheckRollup }, ['a', 'b', 'c'])).toEqual({
    state: 'OPEN',
    mergeable: 'UNKNOWN',
    head: '01234567',
    checks: [
      { name: 'a', result: 'ERROR', state: 'red' },
      { name: 'b', result: 'PENDING', state: 'pending' },
      { name: 'c', result: 'NOT FOUND', state: 'pending' },
    ],
  })
})

test('an answer with a null list of checks has no results', () => {
  const { checks } = stateOf({ statusCheckRollup: null }, ['a'])
  expect(checks).toEqual([
    { name: 'a', result: 'NOT FOUND', state: 'pending' },
  ])
})

const EARLY = '2026-01-01T10:00:00Z'
const LATE = '2026-01-01T11:00:00Z'
const NOT_STARTED = '0001-01-01T00:00:00Z'

test.each([
  ['a later start', 'SUCCESS', LATE, 'FAILURE', EARLY, 'SUCCESS'],
  ['a rerun that did not start', '', NOT_STARTED, 'FAILURE', LATE, 'PENDING'],
  ['the worst of one start', 'FAILURE', LATE, 'SUCCESS', LATE, 'FAILURE'],
])('the newest result counts: %s', (_, one, start, two, other, result) => {
  const first = { name: 'a', conclusion: one, startedAt: start }
  const second = { name: 'a', conclusion: two, startedAt: other }

  for (const statusCheckRollup of [[first, second], [second, first]]) {
    const { checks } = stateOf({ statusCheckRollup }, ['a'])
    expect(checks).toMatchObject([{ name: 'a', result }])
  }
})

test.each([
  ['green', { conclusion: 'SUCCESS' }],
  ['pending', { conclusion: '' }],
  ['red', { conclusion: 'FAILURE' }],
])('one %s check decides beside a green one', (state, check) => {
  const statusCheckRollup = [
    { name: 'error-pages', conclusion: 'SUCCESS' },
    { name: 'b', ...check },
  ]
  const { checks } = stateOf({ statusCheckRollup }, ['error-pages', 'b'])
  expect([isGreen(checks), isRed(checks)])
    .toEqual([state === 'green', state === 'red'])
})

test('a wait writes at most one line each minute', () => {
  expect([20, 25, 90].map(triesPerLine)).toEqual([3, 3, 1])
})
