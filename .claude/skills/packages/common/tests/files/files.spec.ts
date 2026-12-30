import { afterAll, expect, test } from 'bun:test'
import { mkdirSync } from 'node:fs'

import {
  errorName,
  errorNumber,
  hasText,
  isFolder,
  osErrorText,
  reasonOf,
  textOfFile,
} from '../../src/files/index.ts'
import { makeFolder, putFile, removeFolder } from '../../src/testing/index.ts'

const root = makeFolder()
afterAll(() => removeFolder(root))

test('only a file that is not empty has a text', () => {
  mkdirSync(`${root}/folder`)
  putFile(`${root}/empty`, '')
  putFile(`${root}/full`, 'a')
  expect(['folder', 'empty', 'none', 'full'].map(name => hasText(`${root}/${name}`)))
    .toEqual([false, false, false, true])
  expect(textOfFile(`${root}/none`)).toBe('')
  expect(textOfFile(`${root}/full`)).toBe('a')
  expect(isFolder(`${root}/folder`)).toBe(true)
  expect(isFolder(`${root}/full`)).toBe(false)
})

test('an error of the operating system', () => {
  const error = Object.assign(new Error('ENOENT: x'), { code: 'ENOENT' })
  expect(osErrorText(error, "it's"))
    .toBe(`[Errno 2] No such file or directory: "it's"`)
  expect(reasonOf(error)).toBe('No such file or directory')
  expect([errorName(error), errorNumber(error)]).toEqual(['ENOENT', 2])
})

test('an error with no text or number in the table', () => {
  const error = Object.assign(new Error('EXDEV: cross-device link, x'), { code: 'EXDEV' })
  expect(reasonOf(error)).toBe('Cross-device link')
  expect(reasonOf(new Error('other'))).toBe('Other')
  expect(osErrorText(new Error('other'), 'a')).toBe('other')
  expect([errorName('x'), errorNumber(new Error('x'))]).toEqual(['', 1])
})
