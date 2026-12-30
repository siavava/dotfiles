import { afterEach, expect, test } from 'bun:test'
import { join } from 'node:path'

import {
  changedFiles,
  filesBelow,
  gitEnv,
  makeFolder,
  mustRun,
  putFile,
  removeFolder,
  signedGit,
} from '../../src/testing/index.ts'

const root = makeFolder()
afterEach(() => removeFolder(root))

test('the changed files have the new, the other and the removed ones', () => {
  putFile(join(root, 'files/same'), 'a')
  putFile(join(root, 'files/other'), 'a')
  const before = { ...filesBelow(join(root, 'files')), gone: 'a' }
  putFile(join(root, 'files/other'), 'b')
  putFile(join(root, 'files/deep/new'), 'c')

  expect(changedFiles(before, filesBelow(join(root, 'files'))))
    .toEqual({ other: 'b', 'deep/new': 'c', gone: null })
})

test('a commit of the throwaway git has a good signature', () => {
  putFile(join(root, 'repo/a'), 'a')
  signedGit(root)
  const git = (...args: string[]): string =>
    mustRun(['git', ...args], { ...process.env, ...gitEnv(root) }, join(root, 'repo'))

  git('init', '-q')
  git('add', 'a')
  git('commit', '-q', '-m', 'one')
  expect(git('log', '--format=%G? %s').trim()).toBe('G one')
})
