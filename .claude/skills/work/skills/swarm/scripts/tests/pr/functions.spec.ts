import { describe, expect, test } from 'bun:test'

import { holdOutput } from '@skills/common/output'

import {
  areaOf,
  folderOf,
  hasSection,
  labelsAskToWait,
  listedReasons,
  proofText,
  provesPass,
  Report,
  rowsOf,
  sharedFolders,
  splitSeen,
  unsignedOf,
  type OpenPullRequest,
} from '#pr'

test('a report keeps the worst line', () => {
  const output = holdOutput()
  const report = new Report(output)
  expect(report.code()).toBe(0)
  report.look('b')
  expect(report.code()).toBe(3)
  report.fault('a')
  expect(report.code()).toBe(1)
  expect(output.text()).toBe('?? b\n!! a\n')
})

describe('the local proof', () => {
  test('the proof of an account for a head', () => {
    const body = 'LOCAL VERIFIED abc\nRESULT: ALL PASS'
    const comments = [
      { user: { login: 'me' }, body },
      { user: { login: 'me' }, body: `> ${body}` },
      { user: { login: 'you' }, body },
      { user: null, body: null },
    ]
    expect(proofText(comments, 'me', 'abc')).toBe(body)
    expect(proofText(comments, 'me', 'abd')).toBe('')
    expect(proofText([
      ...comments,
      { user: { login: 'me' }, body: 'LOCAL VERIFIED abc\nRESULT: 1 FAILED' },
      { user: { login: 'me' }, body: 'thanks' },
    ], 'me', 'abc')).toBe('LOCAL VERIFIED abc\nRESULT: 1 FAILED')
    expect(provesPass(body)).toBe(true)
    expect(provesPass('x RESULT: ALL PASS')).toBe(false)
  })
})

describe('body', () => {
  test.each([
    ['do-not-merge', true],
    ['DO NOT MERGE', true],
    ['not to merge', true],
    ['on hold', true],
    ['bug Blocked', true],
    ['merge', false],
    ['onhold', false],
    ['', false],
  ])('label %p', (labels, asks) => {
    expect(labelsAskToWait(labels)).toBe(asks)
  })

  test('sections', () => {
    expect(hasSection('a\n## Why\r\n', 'Why')).toBe(true)
    expect(hasSection('a ## Why', 'Why')).toBe(false)
    expect(hasSection('### Why', 'Why')).toBe(false)
    expect(hasSection('## Why', '(')).toBe(false)
  })
})

describe('branch', () => {
  test('areas and folders', () => {
    expect(['a', 'a/b', 'a/b/c/d'].map(areaOf)).toEqual(['a', 'a', 'a/b'])
    expect(['a', 'a/b', 'a/b/c'].map(folderOf)).toEqual(['.', 'a', 'a/b'])
    expect(sharedFolders(['z/a', 'b', 'c/d'], ['z/b', 'x', 'd/c'])).toEqual(['.', 'z'])
  })

  test('commits with no good signature', () => {
    expect(unsignedOf(['G a me', 'N b me', 'N c tool', 'U d me'], 'me')).toEqual(['b=N', 'd=U'])
  })
})

test('the rows of a file of watch', () => {
  const row = { localProof: false }
  expect(rowsOf('READY\na.b#12 one\tchecks=2\n- a#1 one: x\na#2 \na#3')).toEqual([
    { repo: 'a.b', number: '12', slug: 'one', ...row },
    { repo: 'a', number: '2', slug: '', ...row },
  ])
})

describe('watch', () => {
  const pull: OpenPullRequest = {
    number: 1,
    headRefName: 'one',
    headRefOid: 'abc',
    isDraft: false,
    mergeable: 'MERGEABLE',
    body: null,
    statusCheckRollup: [{ conclusion: 'SUCCESS' }],
  }

  test('reasons', () => {
    expect(listedReasons(pull, 1, /hold/i)).toBe('')
    expect(listedReasons({ ...pull, body: 'Hold \n\nx' }, 2, /hold/i))
      .toBe('checks 1 of 2, asks to wait: Hold')
    expect(listedReasons({ ...pull, isDraft: true, mergeable: 'UNKNOWN' }, 1, /hold/i))
      .toBe('draft, mergeable not known')
  })

  test('splits the lines', () => {
    expect(splitSeen('+ a\n- b\n')).toEqual({ ready: ['a'], skipped: ['- b'] })
  })
})
