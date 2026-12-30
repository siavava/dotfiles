import { expect, test } from 'bun:test'

import { attributionLines, stateOf } from '#merge-train'

test('a tab and a line end in a title become text, a backslash stays', () => {
  const answer = {
    headRefOid: 's',
    mergeable: 'MERGEABLE',
    state: 'OPEN',
    title: 'a\tb\\c\n',
    statusCheckRollup: [{ conclusion: null, status: 'QUEUED' }, {}],
  }
  expect(stateOf(answer)).toEqual({
    sha: 's',
    mergeable: 'MERGEABLE',
    state: 'OPEN',
    title: 'a\\tb\\c\\n',
    checks: 'QUEUED,PENDING',
    counts: { ok: 0, skipped: 0, pending: 2, red: 0, total: 2 },
  })
})

test('each attribution line of a merged message counts', () => {
  expect(attributionLines('a\nGenerated with b\nCo-Authored-By: c')).toBe(2)
})

test('only the newest result of a check counts and shows', () => {
  const failed = { name: 'unit', conclusion: 'FAILURE', startedAt: '2030-01-01T00:00:00Z' }
  const passed = { name: 'unit', conclusion: 'SUCCESS', startedAt: '2030-01-01T01:00:00Z' }
  expect(stateOf({ statusCheckRollup: [passed, failed] })).toMatchObject({
    checks: 'SUCCESS',
    counts: { ok: 1, red: 0, total: 1 },
  })
})
