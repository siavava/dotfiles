import { afterAll, describe, expect, test } from 'bun:test'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'

import { isFolder } from '@skills/common/files'
import { holdOutput, Stop } from '@skills/common/output'
import { makeFolder, removeFolder } from '@skills/common/testing'

import {
  finishedOf,
  hasBranch,
  isBuild,
  makeFolders,
  movePath,
  parseItem,
  readStatus,
  removeTree,
  repoNames,
  requireSpace,
  rowOf,
  trashTime,
} from '#worktree'

const root = makeFolder()
afterAll(() => removeFolder(root))

/** Returns the stop of a call, or null when it does not stop. */
function stopOf(work: () => unknown): Stop | null {
  try {
    work()
  } catch (error) {
    return error as Stop
  }

  return null
}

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

  test.each([
    [2, 2, null],
    [3, 2.5, null],
    [1, 2, 'STOP: 1 GiB free, and the floor is 2'],
    [2.7, 2.5, null],
    [2, 2.5, 'STOP: 2 GiB free, and the floor is 2.5'],
    [2.48, 2.5, 'STOP: 2.4 GiB free, and the floor is 2.5'],
    [NaN, 2, 'STOP: the free space of /disk is not known'],
    [9, NaN, 'STOP: "min_free_gib" is not a number: NaN'],
    [9, '2' as unknown as number, 'STOP: "min_free_gib" is not a number: 2'],
  ])('%p GiB free with the floor %p', (free, floor, text) => {
    const stop = stopOf(() => requireSpace(free, floor, '/disk'))
    expect(stop?.text ?? null).toBe(text)
    expect(stop?.code ?? 1).toBe(1)
  })
})

describe('clear', () => {
  test('isBuild needs a full part of the path', () => {
    expect(isBuild('a/target/out', ['target'])).toBe(true)
    expect(isBuild('target', ['dist', 'target'])).toBe(true)
    expect(isBuild('targets/out', ['target'])).toBe(false)
    expect(isBuild('a', [])).toBe(false)
  })

  test('isBuild takes an entry with a space as one name', () => {
    expect(isBuild('a/My build/out', ['My build'])).toBe(true)
    expect(isBuild('a/build', ['My build'])).toBe(false)
    expect(isBuild('My', ['My build'])).toBe(false)
    expect(isBuild('target', [' target ', ''])).toBe(true)
    expect(isBuild('notes', [' '])).toBe(false)
  })

  test('readStatus', () => {
    const names = ['target']
    expect(readStatus('', names)).toEqual({ build: [], fault: '' })
    expect(readStatus('!! target/\n!! a/target', names))
      .toEqual({ build: ['target', 'a/target'], fault: '' })
    expect(readStatus('!! target/\n!! notes/', names).fault)
      .toBe('git ignores notes/, and it is not build output')

    expect(readStatus('!! "a b/My build/"\n!! "a\\"b/"', ['My build', 'a"b']))
      .toEqual({ build: ['a b/My build', 'a"b'], fault: '' })

    for (const row of ['?? a', ' M a', 'A  target/a', 'R  a -> b']) {
      expect(readStatus(row, names).fault).toBe('files are not committed')
    }
  })

  test('hasBranch', () => {
    const list = 'worktree /a\nHEAD 1\nbranch refs/heads/one-more\n'
    expect(hasBranch(list, 'refs/heads/one-more')).toBe(true)
    expect(hasBranch(list, 'refs/heads/one')).toBe(false)
    expect(hasBranch(list, 'refs/heads/one.more')).toBe(false)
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

  test('makeFolders names the fault', () => {
    writeFileSync(`${root}/file`, '')
    const output = holdOutput('merged')
    expect(makeFolders(`${root}/file/a/b`, output)).toBe(false)
    expect(output.text()).toBe(`mkdir: ${root}/file: Not a directory\n`)
  })
})
