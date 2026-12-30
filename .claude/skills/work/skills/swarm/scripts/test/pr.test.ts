import { afterAll, describe, expect, test } from 'bun:test'
import { mkdirSync, writeFileSync } from 'node:fs'

import { folderOf, sharedFolders } from '../lib/pr-base.ts'
import { hasSection, hasText, labelsAskToWait, textOfFile } from '../lib/pr-body.ts'
import { areaOf, countLongLines, unsignedOf } from '../lib/pr-branch.ts'
import { countChecks, isRed, proofText, provesPass } from '../lib/pr-checks.ts'
import { groupChecks } from '../lib/pr-ci.ts'
import { jsonDocuments, type CheckRun, type OpenPullRequest } from '../lib/pr-github.ts'
import { messageFaults, messageText } from '../lib/pr-message.ts'
import { rowsOf } from '../lib/pr-ready.ts'
import { Report } from '../lib/pr-report.ts'
import { listedReasons, splitSeen } from '../lib/pr-watch.ts'
import { holdOutput } from '../lib/output.ts'
import { makeFolder, removeFolder } from './helpers.ts'

const root = makeFolder()
afterAll(() => removeFolder(root))

const run = (id: number, conclusion: string | null, status = 'completed'): CheckRun =>
  ({ id, name: `job ${id}`, conclusion, status })

test('JSON documents that follow each other', () => {
  expect(jsonDocuments('')).toEqual([])
  expect(jsonDocuments('{"a":"}]\\"{"}\n[1,[2]] {}')).toEqual([{ a: '}]"{' }, [1, [2]], {}])
  expect(() => jsonDocuments('{"a":1}{"b"')).toThrow(SyntaxError)
  expect(() => jsonDocuments('<html>')).toThrow(SyntaxError)
})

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

describe('checks', () => {
  test('an empty conclusion is a check that runs, also with a state', () => {
    expect(countChecks([
      { conclusion: '', state: 'SUCCESS' },
      { conclusion: null, state: 'SUCCESS' },
      { conclusion: 'TIMED_OUT' },
      { conclusion: 'NEUTRAL' },
      {},
    ])).toEqual({ ok: 1, skipped: 1, pending: 2, red: 1, total: 5 })
  })

  test('red and grouped', () => {
    expect(isRed(run(1, null))).toBe(true)
    expect(isRed(run(1, 'neutral'))).toBe(false)

    const checks = [run(1, 'success'), run(2, 'skipped'), run(3, 'failure'), run(4, null, 'queued')]
    expect(groupChecks(checks)).toEqual({ ok: 1, run: 1, failed: [checks[2]!] })
  })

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

  test('files', () => {
    mkdirSync(`${root}/folder`)
    writeFileSync(`${root}/empty`, '')
    writeFileSync(`${root}/full`, 'a')
    expect(['folder', 'empty', 'none', 'full'].map(name => hasText(`${root}/${name}`)))
      .toEqual([false, false, false, true])
    expect(textOfFile(`${root}/none`)).toBe('')
  })
})

test('the squash message', () => {
  expect(messageText('a\n\nCo-Authored-By: evilalt <x>\n')).toBe('a')
  expect(messageFaults('')).toEqual([])
  expect(messageFaults('a'.repeat(601))).toEqual(['the message has 601 characters'])
  expect(messageFaults('a\n 1. b')).toEqual([
    'the message is not one paragraph',
    'the message is a list',
  ])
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

  test('long lines are counted in characters, without the file names', () => {
    const lines = ['+1234', '+12345', '+éé─\u{1f600}', '+éé─\u{1f600}5', '-12345', '+++12345']
    expect(countLongLines(lines, 4)).toBe(2)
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
