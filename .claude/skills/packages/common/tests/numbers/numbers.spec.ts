import { afterEach, expect, test } from 'bun:test'

import {
  checkPullNumber,
  minutesToSeconds,
  plainWhole,
  secondsFrom,
  wholeFrom,
  wholeNumber,
} from '../../src/numbers/index.ts'
import type { Stop } from '../../src/output/index.ts'

const NAME = 'TEST_NUMBER'
afterEach(() => {
  delete process.env[NAME]
})

test.each([
  ['0', 0],
  ['24', 24],
  ['010', 10],
  [' 3 ', null],
  ['-1', null],
  ['+1', null],
  ['1_000', null],
  ['1.5', null],
  ['1e3', null],
  ['9'.repeat(20), null],
  ['x', null],
  ['', null],
])('the whole number %j', (text, value) => {
  expect(plainWhole(text)).toBe(value)
})

/** Returns the stop of a call, or null when it does not stop. */
function stopOf(work: () => unknown): Stop | null {
  try {
    work()
  } catch (error) {
    return error as Stop
  }

  return null
}

test('an argument that is not a number stops with 2', () => {
  expect(wholeNumber('5', 'the count')).toBe(5)
  expect(stopOf(() => wholeNumber('1h', 'the count')))
    .toMatchObject({ code: 2, text: 'the count is not a whole number: 1h' })
})

test('a variable has a default, and a wrong one stops with 2', () => {
  expect([wholeFrom(NAME, 3), secondsFrom(NAME, 0.5)]).toEqual([3, 0.5])
  process.env[NAME] = '7'
  expect([wholeFrom(NAME, 3), secondsFrom(NAME, 1)]).toEqual([7, 7])
  process.env[NAME] = '0.5'
  expect(secondsFrom(NAME, 1)).toBe(0.5)
  expect(stopOf(() => wholeFrom(NAME, 3)))
    .toMatchObject({ code: 2, text: `config: ${NAME} is not a whole number: 0.5` })

  for (const text of ['x', ' ', '-1', '1.', '.5']) {
    process.env[NAME] = text
    expect(stopOf(() => secondsFrom(NAME, 1)))
      .toMatchObject({ code: 2, text: `config: ${NAME} is not a number of seconds: ${text}` })
  }
})

test('a time that no timer can hold stops with 2', () => {
  expect(minutesToSeconds('0', 'WAIT')).toBe(0)
  expect(minutesToSeconds('35791', 'WAIT')).toBe(2_147_460)
  expect(stopOf(() => minutesToSeconds('35792', 'WAIT')))
    .toMatchObject({ code: 2, text: 'WAIT is over 35791 minutes: 35792' })
  expect(stopOf(() => minutesToSeconds('1h', 'WAIT')))
    .toMatchObject({ code: 2, text: 'WAIT is not a whole number: 1h' })

  process.env[NAME] = '2147483'
  expect(secondsFrom(NAME, 1)).toBe(2_147_483)

  for (const text of ['2147483.5', '2147484', '9'.repeat(400)]) {
    process.env[NAME] = text
    expect(stopOf(() => secondsFrom(NAME, 1)))
      .toMatchObject({ code: 2, text: `config: ${NAME} is over 2147483 seconds: ${text}` })
  }
})

test('the number of a pull request', () => {
  expect(stopOf(() => checkPullNumber('12'))).toBeNull()

  for (const text of ['one', '0', '012', '-1', '1.5', '']) {
    expect(stopOf(() => checkPullNumber(text)))
      .toMatchObject({ code: 2, text: `STOP: '${text}' is not the number of a pull request` })
  }
})
