import { afterEach, describe, expect, test } from 'bun:test'

import {
  byCodePoint,
  chomp,
  firstLine,
  fieldsOf,
  firstPart,
  lastPart,
  lengthOf,
  linesOf,
  padded,
  shellWords,
  sortedSet,
  sortUnique,
  splitLines,
  splitWords,
  strip,
  tailLines,
  utcMinute,
} from '../../src/text/index.ts'

/** The variables of the locale go back after each test. */
const VARIABLES = ['LC_ALL', 'LC_COLLATE', 'LC_CTYPE', 'LANG']
const before = VARIABLES.map(name => [name, process.env[name]] as const)

afterEach(() => {
  for (const [name, value] of before) {
    if (value === undefined) {
      delete process.env[name]
    } else {
      process.env[name] = value
    }
  }
})

describe('words and lines', () => {
  test('of all scripts', () => {
    expect(splitWords(' a\u00a0b\x1cc\u3000 d\ufeff ')).toEqual(['a', 'b', 'c', 'd\ufeff'])
    expect(strip('\x85 a b\u3000')).toBe('a b')
    expect(splitLines('a\nb\r\nc\x0bd\u2028\ne\n\n')).toEqual(['a', 'b', 'c', 'd', '', 'e', ''])
    expect(splitLines('')).toEqual([])
  })

  test('that only a space, a tab or a line feed divides', () => {
    expect(shellWords(' A1  A2\tA3\n\u00a0')).toEqual(['A1', 'A2', 'A3', '\u00a0'])
    expect(linesOf('a\r\n\nb\n')).toEqual(['a\r', '', 'b'])
    expect(linesOf('')).toEqual([])
  })

  test('the last lines keep their line ends', () => {
    expect(tailLines('a\nb\nc\n', 2)).toBe('b\nc\n')
    expect(tailLines('a\n\nb', 2)).toBe('\nb')
  })

  test('the last field of a row holds the rest', () => {
    expect(fieldsOf('  api  one 1  a b ', 4)).toEqual(['api', 'one', '1', 'a b'])
    expect(fieldsOf('api', 3)).toEqual(['api', '', ''])
  })
})

test('a cut and a width count full characters', () => {
  expect(firstPart('a😀😀', 2)).toBe('a😀')
  expect(lastPart('😀😀b', 2)).toBe('😀b')
  expect(firstPart('ab', 5)).toBe('ab')
  expect(padded('😀', 3)).toBe('😀  ')
  expect(padded('long', 2)).toBe('long')
})

describe('the order', () => {
  test('of code points', () => {
    expect(['\u{1f600}', '\uff5a', 'b', 'ab', 'a', 'B'].sort(byCodePoint))
      .toEqual(['B', 'a', 'ab', 'b', '\uff5a', '\u{1f600}'])
    expect(sortedSet(['b', 'a', 'b'])).toEqual(['a', 'b'])
  })

  test('of the locale', () => {
    process.env.LC_ALL = 'C'
    expect(sortUnique(['b', 'a', 'B', 'a'])).toEqual(['B', 'a', 'b'])
    process.env.LC_ALL = 'en_US.UTF-8'
    expect(sortUnique(['b', 'a', 'B', 'a'])).toEqual(['a', 'b', 'B'])
  })
})

test('a length counts characters', () => {
  expect(lengthOf('é—x\u{1f600}')).toBe(4)
})

test('the first line, and a text without its last line ends', () => {
  expect([firstLine('a\nb'), firstLine('')]).toEqual(['a', ''])
  expect(chomp('a\n\nb\n\n')).toBe('a\n\nb')
})

test('the time of a ledger line is in UTC', () => {
  expect(utcMinute(new Date('2026-01-02T03:04:59Z'))).toBe('2026-01-02 03:04')
  expect(utcMinute()).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d$/)
})
