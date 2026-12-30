import { expect, test } from 'bun:test'

import {
  factsPermit,
  faultLines,
  hasIds,
  mergeLine,
  mergeStateOf,
  namesHead,
  needsWord,
  parseOptions,
  subjectIn,
  type Landing,
} from '#land'

test('parseOptions stops at the first argument that is no option', () => {
  const { options, rest } = parseOptions(['--word', 'yes', '--local', 'api', '--after'])
  expect(options).toEqual({ word: 'yes', reason: '', local: true, after: false })
  expect(rest).toEqual(['api', '--after'])
  expect(parseOptions(['--not-a-wait', 'why', '--after']).options)
    .toEqual({ word: '', reason: 'why', local: false, after: true })
  expect(() => parseOptions(['--word'])).toThrow()
})

test('needsWord', () => {
  expect(needsWord('green', { word: '', local: false })).toBe(false)
  expect(needsWord('green', { word: '', local: true })).toBe(true)
  expect(needsWord('ask', { word: '', local: false })).toBe(true)
  expect(needsWord('ask', { word: 'yes', local: true })).toBe(false)
})

test('factsPermit', () => {
  expect(factsPermit(0, '')).toBe(true)
  expect(factsPermit(3, '')).toBe(false)
  expect(factsPermit(3, 'why')).toBe(true)
  expect(factsPermit(1, 'why')).toBe(false)
  expect(factsPermit(124, 'why')).toBe(false)
})

const FACTS = '== api#1 one CLEAN head=abc\n?? can be\n!! fault\nsubject: (feat): a\nsubject: b'

test('the lines of the facts', () => {
  expect(faultLines(FACTS)).toEqual(['?? can be', '!! fault'])
  expect(namesHead(FACTS, 'abc')).toBe(true)
  expect(namesHead(FACTS, 'ab')).toBe(false)
  expect(namesHead(FACTS, 'bc')).toBe(false)
  expect(subjectIn(FACTS)).toBe('(feat): a')
  expect(subjectIn('no subject')).toBe('')
})

test('mergeStateOf', () => {
  const answer = { state: 'MERGED', headRefOid: 'a', mergeCommit: { oid: 'b' } }
  expect(mergeStateOf(answer)).toEqual({ state: 'MERGED', head: 'a', squash: 'b' })
  expect(mergeStateOf({ ...answer, state: 'OPEN', mergeCommit: null }).squash).toBe('-')
  expect(mergeStateOf(null).state).toBe('')
})

test('the ledger line of a merge', () => {
  const landing = { repo: { name: 'api' }, id: '1', note: 'adds', word: '', reason: '' } as Landing
  const line = (ids: string, more: Partial<Landing> = {}): string =>
    mergeLine({ ...landing, ...more }, '1234567890', ids, 'Worktree removed')

  expect(line('A1 A2 ')).toBe('merged api#1 12345678: [A1 A2] adds. Worktree removed ')
  expect(line('', { word: 'yes', reason: 'rows' })).toBe('merged api#1 12345678: adds. '
    + 'Worktree removed The user: "yes" Read as no wait: rows')
})

test('hasIds', () => {
  expect(hasIds('  ')).toBe(false)
  expect(hasIds('A1 ')).toBe(true)
})
