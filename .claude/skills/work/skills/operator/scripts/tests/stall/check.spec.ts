import { expect, test } from 'bun:test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { makeFolder, mustRun, removeFolder } from '@skills/common/testing'

import { ageInSeconds, checkStall, stallFault } from '#stall'

test.each([
  ['ok 600s', undefined],
  ['ok 601s', 'idle 601s'],
  ['PENDING Bash 601s', 'PENDING Bash 601s'],
])('the fault of the stall report %j is %j', (report, fault) => {
  expect(stallFault(report)).toBe(fault)
})

test('a time limit ends a stall check that hangs', async () => {
  const home = makeFolder()
  const before = process.env.HOME
  const folder = join(home, '.claude/projects/-wt')
  mkdirSync(folder, { recursive: true })
  // A read of a pipe without a writer does not end.
  mustRun(['mkfifo', join(folder, 'a.jsonl')])

  try {
    process.env.HOME = home
    expect(await checkStall('/wt', 1)).toBe('the stall check took over 1 seconds')
  } finally {
    process.env.HOME = before
    removeFolder(home)
  }
})

test('the age of an event is a number of whole seconds', () => {
  const now = Date.parse('2026-01-01T00:01:00Z')
  expect(ageInSeconds('2026-01-01T00:00:00.500Z', now)).toBe(59)
  expect(ageInSeconds('2026-01-01T02:00:00+02:00', now)).toBe(60)
  expect(ageInSeconds('2026-01-01T00:01:00.500Z', now)).toBe(0)
  expect(ageInSeconds('2026-01-01T00:02:00Z', now)).toBe(-60)
  expect(() => ageInSeconds('2026-01-01T00:00:00', now)).toThrow()
})
