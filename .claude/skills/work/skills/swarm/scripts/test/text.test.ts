/** `lib/text.ts`, and the counts and lengths of `lib/pr-text.ts`. */
import { afterEach, describe, expect, test } from 'bun:test'

import { countLines, countLinesDown, lengthOf } from '../lib/pr-text.ts'
import {
  byCodePoint,
  fieldsOf,
  firstPart,
  lastPart,
  linesOf,
  padded,
  shellWords,
  sortedSet,
  sortUnique,
  splitLines,
  splitWords,
  strip,
  tailLines,
} from '../lib/text.ts'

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

test('a count has four places, and 1000 has no space before it', () => {
  expect(countLines(['b', 'a', 'b'])).toEqual([' 1 a', ' 2 b'])
  expect(countLinesDown(['b', 'c', 'a', 'c'])).toEqual([' 2 c', ' 1 b', ' 1 a'])
  expect(countLines(Array(1000).fill('a  b'))).toEqual(['1000 a b'])
})

test.each(['C', 'en_US.UTF-8'])('the length of a text in the locale %s', locale => {
  const { LC_ALL } = process.env
  process.env.LC_ALL = locale

  try {
    expect(lengthOf('é—x\u{1f600}')).toBe(4)
  } finally {
    if (LC_ALL === undefined) {
      delete process.env.LC_ALL
    } else {
      process.env.LC_ALL = LC_ALL
    }
  }
})
