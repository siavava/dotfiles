import { afterAll, describe, expect, test } from 'bun:test'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'

import { answerIn } from '../lib/agents-answer.ts'
import { isFolder, reasonOf } from '../lib/files.ts'
import { holdOutput } from '../lib/output.ts'
import { Stop } from '../lib/stop.ts'
import { hasBranch, isBuild, readStatus } from '../lib/worktree-clear.ts'
import { makeFolders, movePath, removeTree } from '../lib/worktree-files.ts'
import { finishedOf, rowOf } from '../lib/worktree-later.ts'
import { isBelowFloor, parseItem, repoNames } from '../lib/worktree-make.ts'
import { requireInteger, shellInteger } from '../lib/worktree-number.ts'
import { trashTime } from '../lib/worktree-trash.ts'
import { makeFolder, removeFolder } from './helpers.ts'

const root = makeFolder()
afterAll(() => removeFolder(root))

test.each([
  ['0', 0],
  ['24', 24],
  [' 3 ', 3],
  ['-1', -1],
  ['010', 8],
  ['08', null],
  ['1.5', null],
  ['x', null],
  ['', null],
] as const)('shellInteger of "%s"', (text, value) => {
  expect(shellInteger(text)).toBe(value)
})

test('a word as a number ends with 0, and another text with 1', () => {
  const codeOf = (text: string): number => {
    try {
      requireInteger(text, 'hours')
    } catch (error) {
      return (error as Stop).code
    }

    return -1
  }

  expect(['5', 'word', '1h', '1.5'].map(codeOf)).toEqual([-1, 0, 1, 1])
})

describe('make', () => {
  test.each([
    ['api:one', 'one', ''],
    ['api:one:', 'one', ''],
    ['api:one:two', 'one', 'two'],
    ['api:one:two:', 'one', 'two'],
    ['api:one::/text', 'one', ':/text'],
    ['api:one:a:b:', 'one', 'a:b:'],
    ['api::x', '', 'x'],
    ['api:one\nx:y', 'one', ''],
  ])('parseItem of "%s"', (item, slug, start) => {
    expect(parseItem(item)).toEqual({ slug, start })
  })

  test('repoNames', () => {
    expect(repoNames(['web:a', 'api:b', 'web:c', '', ':x'])).toEqual(['api', 'web'])
  })

  test('a floor with a fraction and an unknown disk do not stop', () => {
    expect(isBelowFloor(1, 2)).toBe(true)
    expect(isBelowFloor(2, 2)).toBe(false)
    expect(isBelowFloor(1, 2.5)).toBe(false)
    expect(isBelowFloor(NaN, 2)).toBe(false)
  })
})

describe('clear', () => {
  test('isBuild needs a full part of the path', () => {
    expect(isBuild('a/target/out', ['target'])).toBe(true)
    expect(isBuild('target', ['dist', 'target'])).toBe(true)
    expect(isBuild('targets/out', ['target'])).toBe(false)
    expect(isBuild('a', [])).toBe(false)
  })

  test('readStatus', () => {
    const names = ['target']
    expect(readStatus('', names)).toEqual({ build: [], fault: '' })
    expect(readStatus('!! target/\n!! a/target', names))
      .toEqual({ build: ['target', 'a/target'], fault: '' })
    expect(readStatus('!! target/\n!! notes/', names).fault)
      .toBe('git ignores notes/, and it is not build output')

    for (const row of ['?? a', ' M a', 'A  target/a', 'R  a -> b']) {
      expect(readStatus(row, names).fault).toBe('files are not committed')
    }
  })

  test('hasBranch', () => {
    const list = 'worktree /a\nHEAD 1\nbranch refs/heads/one-more\n'
    expect(hasBranch(list, 'refs/heads/one-more')).toBe(true)
    expect(hasBranch(list, 'refs/heads/one')).toBe(false)
    // A dot matches each character. It can only keep a branch.
    expect(hasBranch(list, 'refs/heads/one.more')).toBe(true)
  })

  test('the row of a package', () => {
    const finished = { repo: 'api', slug: 'one', id: '1', head: 'abc' }
    expect(rowOf(finished)).toBe('api one 1 abc')
    expect(finishedOf(rowOf(finished))).toEqual(finished)
  })
})

test.each([
  ['one-12-1798544034', 1798544034],
  ['a.b-c_d-solo-1798544034', 1798544034],
  ['foreign', null],
  ['one-179854403', null],
  ['one-1798544034-x', null],
  ['a b-1798544034', null],
  ['1798544034', null],
])('trashTime of "%s"', (name, time) => {
  expect(trashTime(name)).toBe(time)
})

describe('files', () => {
  const otherDisk = (): never => {
    throw Object.assign(new Error('EXDEV: cross-device link'), { code: 'EXDEV' })
  }

  test('movePath to another disk copies all and then removes the source', () => {
    makeFolders(`${root}/from/a`)
    writeFileSync(`${root}/from/a/b`, 'text')
    symlinkSync('a/b', `${root}/from/link`)
    expect(movePath(`${root}/from`, `${root}/to`, undefined, otherDisk)).toBe(true)
    expect(existsSync(`${root}/from`)).toBe(false)
    expect(readFileSync(`${root}/to/a/b`, 'utf8')).toBe('text')
    expect(lstatSync(`${root}/to/link`).isSymbolicLink()).toBe(true)
  })

  test('movePath keeps the source after a copy that failed', () => {
    makeFolders(`${root}/stays`)
    const output = holdOutput('merged')
    expect(movePath(`${root}/stays`, `${root}/stays/in`, output, otherDisk)).toBe(false)
    expect(isFolder(`${root}/stays`)).toBe(true)
    expect(output.text()).toStartWith(`mv: rename ${root}/stays to `)
  })

  test('removeTree removes a link and not its target', () => {
    makeFolders(`${root}/target`)
    writeFileSync(`${root}/target/keep`, '')
    mkdirSync(`${root}/gone`)
    symlinkSync(`${root}/target`, `${root}/gone/link`)
    removeTree(`${root}/gone`)
    removeTree(`${root}/gone`)
    expect(existsSync(`${root}/gone`)).toBe(false)
    expect(existsSync(`${root}/target/keep`)).toBe(true)
  })

  test('makeFolders and reasonOf name the fault', () => {
    writeFileSync(`${root}/file`, '')
    const output = holdOutput('merged')
    expect(makeFolders(`${root}/file/a/b`, output)).toBe(false)
    expect(output.text()).toBe(`mkdir: ${root}/file: Not a directory\n`)
    expect(reasonOf(new Error('other'))).toBe('Other')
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
