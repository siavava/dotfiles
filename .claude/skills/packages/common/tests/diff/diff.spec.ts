import { afterAll, expect, test } from 'bun:test'

import { isGenerated, unquoteName, wideLines, wideLinesIn } from '../../src/diff/index.ts'
import {
  gitEnv,
  makeFolder,
  mustRun,
  putFile,
  removeFolder,
  signedGit,
} from '../../src/testing/index.ts'

const root = makeFolder()
afterAll(() => removeFolder(root))

test('the counts of a hunk tell its lines from a file header', () => {
  const line = `+${'x'.repeat(101)}`
  const diff = [
    '--- a/a.ts',
    '+++ b/a.ts',
    '@@ -1 +1,3 @@ x',
    '--- a/old.lock',
    '+++ b/new.lock',
    `+++ ${'x'.repeat(98)}`,
    line,
    '@@ -9,2 +11,0 @@',
    '-a',
    '-b',
    '--- a/x.lock',
    '+++ b/x.lock',
    '@@ -0,0 +1 @@',
    line,
  ]
  expect(wideLines(diff.join('\n'), 100)).toEqual([
    { width: 101, file: 'a.ts' },
    { width: 101, file: 'a.ts' },
  ])
})

test('a generated file has a plain name, end or folder', () => {
  const generated = [
    'bun.lock',
    'a/with space.lock',
    'package-lock.json',
    'lock.json',
    '.cloc',
    'a/__snapshots__/b.ts',
  ]
  const others = ['src/block', 'block.json', 'xsvg', 'my__snapshots__/b.ts']
  expect([...generated, ...others].filter(isGenerated)).toEqual(generated)
})

test('a quoted name of git becomes plain bytes', () => {
  expect(unquoteName('"caf\\303\\251 \\"a\\\\b\\t.md"'))
    .toBe('caf\xc3\xa9 "a\\b\t.md')
  expect(unquoteName('a"b"')).toBe('a"b"')
})

test('the width counts characters, on each configuration of git', async () => {
  const env = gitEnv(root)
  signedGit(root)
  mustRun(['git', 'config', '--global', 'diff.noprefix', 'true'], env)
  mustRun(['git', 'init', '-q', `${root}/repo`], env)
  const commit = (text: string): string => {
    putFile(`${root}/repo/caf\u00e9 a.txt`, text)
    mustRun(['git', 'add', '-A'], env, `${root}/repo`)
    return mustRun(['git', 'commit', '-qm', 'x'], env, `${root}/repo`)
  }
  commit('start\n')
  commit('++345\n1234\n\u00e9\u00e9\u2500\u{1f600}\n\u00e9\u00e9\u2500\u{1f600}5\n')

  expect(await wideLinesIn(`${root}/repo`, 'HEAD~1...HEAD', 4, { env })).toEqual([
    { width: 5, file: 'caf\u00e9 a.txt' },
    { width: 5, file: 'caf\u00e9 a.txt' },
  ])
})
