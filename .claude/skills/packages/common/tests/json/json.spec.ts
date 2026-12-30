/** The JSON files: the texts of the faults, and the order of the keys. */
import { describe, expect, test } from 'bun:test'

import {
  asciiJson,
  isObject,
  jsonDocuments,
  JsonError,
  jsonFault,
  JsonNumber,
  parseJson,
  parseOrdered,
  readOrdered,
  readValue,
  sortedJson,
  type JsonMap,
} from '../../src/json/index.ts'

/** A text and its fault, with the line, the column and the character. */
const FAULTS: [string, string][] = [
  ['', 'Expecting value: line 1 column 1 (char 0)'],
  ['{"a": }', 'Expecting value: line 1 column 7 (char 6)'],
  ['[1,]', 'Expecting value: line 1 column 4 (char 3)'],
  ['[tru]', 'Expecting value: line 1 column 2 (char 1)'],
  ['[-]', 'Expecting value: line 1 column 2 (char 1)'],
  ['{', 'Expecting property name enclosed in double quotes: line 1 column 2 (char 1)'],
  ['{a: 1}', 'Expecting property name enclosed in double quotes: line 1 column 2 (char 1)'],
  ['{"a"', "Expecting ':' delimiter: line 1 column 5 (char 4)"],
  ['{\n  "a": [1', "Expecting ',' delimiter: line 2 column 10 (char 11)"],
  ['{"a": 1 "b": 2}', "Expecting ',' delimiter: line 1 column 9 (char 8)"],
  ['[01]', "Expecting ',' delimiter: line 1 column 3 (char 2)"],
  ['{} x', 'Extra data: line 1 column 4 (char 3)'],
  ['{"é😀": "x', 'Unterminated string starting at: line 1 column 8 (char 7)'],
  ['["a\tb"]', 'Invalid control character at: line 1 column 4 (char 3)'],
  ['["\\x"]', 'Invalid \\escape: line 1 column 3 (char 2)'],
  ['["\\u12"]', 'Invalid \\uXXXX escape: line 1 column 4 (char 3)'],
  ['["\\u', 'Invalid \\uXXXX escape: line 1 column 4 (char 3)'],
  ['\ufeff{}', 'Unexpected UTF-8 BOM (decode using utf-8-sig): line 1 column 1 (char 0)'],
]

const GOOD = [
  '{"a": [1, -2.5e3, true, null], "é😀": "x\\n\\u00e9", "b": {}}',
  ' [ ] ',
  '"x"',
  '-0',
]

describe('faults', () => {
  test.each(FAULTS)('%j', (text, fault) => {
    expect(jsonFault(text)).toBe(fault)
    expect(() => parseJson(text)).toThrow(fault)
    expect(() => readValue(text)).toThrow(SyntaxError)
  })

  test('a good text has none', () => {
    expect(GOOD.map(jsonFault)).toEqual([null, null, null, null])
  })

  test('NaN is no value of a package file or a state', () => {
    expect(() => parseOrdered('[NaN]')).toThrow(JsonError)
    expect(readValue('[NaN, -Infinity]')).toBeArrayOfSize(2)
  })

  test('an error of the operating system', () => {
    expect(() => readOrdered('/no/such')).toThrow('[Errno 2]')
  })
})

describe('order', () => {
  test('the keys and the numbers stay as they are in the file', () => {
    const value = readValue('{"b": 1.0, "12": [true, {"x": "a,]\\"}"}], "1": "\\u00e9"}')

    expect(value).toEqual(new Map<string, any>([
      ['b', new JsonNumber('1.0')],
      ['12', [true, new Map([['x', 'a,]"}']])]],
      ['1', 'é'],
    ]))
    expect([...(value as Map<string, unknown>).keys()]).toEqual(['b', '12', '1'])
  })

  test('a key that comes again keeps its place and takes the last value', () => {
    expect([...parseOrdered('{"a": 1, "b": -1.5e1, "a": 3}') as JsonMap])
      .toEqual([['a', 3], ['b', -15]])
  })

  test('a file that a script writes has sorted keys and only ASCII', () => {
    expect(sortedJson(parseOrdered('{"b": [1, [], {}], "10": null, "9": true}')))
      .toBe('{\n "10": null,\n "9": true,\n "b": [\n  1,\n  [],\n  {}\n ]\n}')
    expect(asciiJson('"\\\n\u0001\u007f/é\u{1f600}'))
      .toBe('"\\"\\\\\\n\\u0001\\u007f/\\u00e9\\ud83d\\ude00"')
  })
})

test('JSON documents that follow each other', () => {
  expect(jsonDocuments('')).toEqual([])
  expect(jsonDocuments('{"a":"}]\\"{"}\n[1,[2]] {}')).toEqual([{ a: '}]"{' }, [1, [2]], {}])
  expect(() => jsonDocuments('{"a":1}{"b"')).toThrow(SyntaxError)
  expect(() => jsonDocuments('<html>')).toThrow(SyntaxError)
})

test('an object is no list and not null', () => {
  expect([{}, [], null, 'a'].map(isObject)).toEqual([true, false, false, false])
})
