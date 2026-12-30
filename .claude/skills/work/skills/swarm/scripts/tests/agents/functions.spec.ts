import { afterAll, describe, expect, test } from 'bun:test'
import { existsSync, writeFileSync } from 'node:fs'

import { JsonNumber, readValue } from '@skills/common/json'
import { makeFolder, removeFolder } from '@skills/common/testing'

import {
  action,
  age,
  answerIn,
  changeTime,
  events,
  get,
  isTrue,
  joinPath,
  linesOfFile,
  need,
  OsError,
  partsOfEvent,
  pathsIn,
  recordsOf,
  repr,
  saidIn,
  str,
  writable,
} from '#agents'

const root = makeFolder()

afterAll(() => removeFolder(root))

function file(name: string, text: string | Uint8Array): string {
  writeFileSync(`${root}/${name}`, text)
  return `${root}/${name}`
}

describe('the values of an event', () => {
  test('show in the form of the earlier records', () => {
    const shown = (text: string): string => repr(readValue(text))

    expect(shown('{"a": "it\'s", "b": "say \\"it\'s\\"", "2": [true, null, {}]}'))
      .toBe(`{'a': "it's", 'b': 'say "it\\'s"', '2': [True, None, {}]}`)
    expect(shown('["\\u0000\\u007f\\u00ad\\u200b\\ud83d\\ude00é\\\\\\t"]'))
      .toBe("['\\x00\\x7f\\xad\\u200b😀é\\\\\\t']")
    expect(shown('["\\ud83d", "\\udbff\\udfff"]')).toBe("['\\ud83d', '\\U0010ffff']")
    expect(shown('[-0, 12345678901234567890123, 1.0, -0.0, 1e3, 1e15, 1e16, 1e-4, 1e-5, 1e999]'))
      .toBe('[0, 12345678901234567890123, 1.0, -0.0, 1000.0, '
        + '1000000000000000.0, 1e+16, 0.0001, 1e-05, inf]')
    expect(shown('[NaN, -Infinity]')).toBe('[nan, -inf]')
    expect(str(null)).toBe('None')
  })

  test('a mark replaces half of a pair', () => {
    expect(writable('😀')).toBe('😀')
    expect(writable('a\ud83d')).toBe('a\ufffd')
  })

  test('fields that are not there and empty values', () => {
    const value = readValue('{"a": null, "b": 0, "c": [], "d": {}, "e": "", "f": 0.5}')
    expect(get(value, 'a', 'x')).toBeNull()
    expect(get(value, 'z', 'x')).toBe('x')
    expect(['a', 'b', 'c', 'd', 'e', 'f'].map(key => isTrue(get(value, key))))
      .toEqual([false, false, false, false, false, true])
    expect(() => need(value, 'z')).toThrow("'z'")
    expect(() => get('text', 'z')).toThrow("'str' object has no attribute 'get'")
  })
})

describe('the files', () => {
  test('lines pass the end of a part, also with \\r\\n and long characters', () => {
    const lines = ['x'.repeat(8191), 'é'.repeat(5000), '', '😀'.repeat(3000), 'end']
    expect([...linesOfFile(file('crlf', lines.join('\r\n')))]).toEqual(lines)
    expect([...linesOfFile(file('cr', lines.join('\r')))]).toEqual(lines)
    expect([...linesOfFile(file('lf', `${lines.join('\n')}\n`))]).toEqual(lines)
    expect([...linesOfFile(file('empty', ''))]).toEqual([])
  })

  test('a wrong byte is replaced in a transcript and refused in a record', () => {
    const path = file('late', Buffer.concat([
      Buffer.from('one\n'.repeat(4000)),
      Buffer.from('é').subarray(0, 1),
    ]))

    expect([...linesOfFile(path)].slice(-2)).toEqual(['one', '\ufffd'])
    expect(() => recordsOf(path)).toThrow("can't decode")
  })

  test('events leave out a broken line', () => {
    expect([...events(file('events', '{"a":1}\n\n{"b\n[]\n'))])
      .toEqual([new Map([['a', new JsonNumber('1')]]), []])
  })

  test('records have no repeated line', () => {
    expect(recordsOf(file('records', 'b\na\nb\n'))).toEqual(['b', 'a'])
    expect(recordsOf(`${root}/none`)).toEqual([])
  })

  test('an error names its number and the path', () => {
    expect(() => changeTime('/no/such')).toThrow(
      new OsError("[Errno 2] No such file or directory: '/no/such'"),
    )
    expect(() => [...linesOfFile(root)]).toThrow('[Errno 21] Is a directory')
  })

  test('an absolute second path stands alone', () => {
    expect([
      joinPath('/a', 'b'),
      joinPath('/a/', 'b'),
      joinPath('', 'b'),
      joinPath('/a', '/b'),
    ]).toEqual(['/a/b', '/a/b', 'b', '/b'])
  })

  test('a folder that does not exist has no paths', () => {
    file('.hidden', '')
    expect(pathsIn(`${root}/none`, () => true)).toEqual([])
    expect(pathsIn(root, () => true)).not.toContain(`${root}/.hidden`)
    expect(existsSync(`${root}/.hidden`)).toBe(true)
  })
})

describe('the events', () => {
  test('age counts full minutes from a stamp with a zone', () => {
    const time = Date.parse('2026-01-01T10:00:00Z')
    expect(age('', time)).toBe(0)
    expect(age('2026-01-01T09:58:30.500Z', time)).toBe(1)
    expect(age('2026-01-01T11:00:00+02:00', time)).toBe(60)
    expect(age('2026-01-01T10:00:01Z', time)).toBe(-1)
    expect(() => age('2026-01-01T10:00:00', time)).toThrow('time stamp')
    expect(() => age('today', time)).toThrow('time stamp')
  })

  test('an action shows the first field with a value', () => {
    const shown = (input: string): string => action(readValue(`{"input": ${input}}`))
    expect(shown('{"command": "a\\nb", "file_path": "/x"}')).toBe('a b')
    expect(shown('{"description": "", "file_path": "/x"}')).toBe('/x')
    expect(shown('{"pattern": "x", "-n": true}')).toBe("{'pattern': 'x', '-n': True}")
    expect(action(new Map())).toBe('{}')
  })

  test('an event with a text has no parts', () => {
    expect(partsOfEvent(readValue('{"message": {"content": "x"}}'))).toEqual([])
    expect(partsOfEvent(readValue('{}'))).toEqual([])
    expect(() => partsOfEvent(readValue('{"message": null}'))).toThrow('NoneType')
  })

  test('said shows calls, texts of the agent and results', () => {
    const event = (type: string, part: string): string[] => saidIn(readValue(
      `{"type": "${type}", "timestamp": "2026-01-01T09:58:30Z",`
      + ` "message": {"content": [${part}]}}`,
    ))

    expect(event('assistant', '{"type": "text", "text": "hi"}')).toEqual(['09:58 SAY hi'])
    expect(event('user', '{"type": "text", "text": "hi"}')).toEqual([])
    expect(event('user', '{"type": "tool_result"}')).toEqual(['09:58 GOT None'])
    expect(event('assistant', '{"type": "tool_use", "input": {"command": "ls"}}'))
      .toEqual(['09:58 RUN ls'])
  })
})

test.each([
  [0, 'build of one\n', 'yes'],
  [1, 'no agent works in one\n', 'no'],
  [1, 'no agent works in on\n', 'broken'],
  [1, '', 'broken'],
  [2, 'no agent works in one\n', 'broken'],
  [2, 'not known: build in wf_one\n', 'maybe'],
] as const)('exit code %d with %j of agents.ts on means %s', (code, stdout, kind) => {
  expect(answerIn(code, stdout, 'one')).toBe(kind)
})
