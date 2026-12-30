import { expect, test } from 'bun:test'

import { canonicalPath, relativePath } from '#paths'

test.each([
  ['a/../b', 'a/../b'],
  ['//a/b', '/a/b'],
  ['./a//b/', 'a/b'],
  ['/../../a/./b//', '/a/b'],
  ['.', '.'],
])('the short form of the path %j is %j', (path, short) => {
  expect(canonicalPath(path)).toBe(short)
})

test.each([
  ['b.md', 'a/c', '../../b.md'],
  ['/x/b.md', '/y', '../x/b.md'],
  ['a/b.md', 'a/../c', '../a/b.md'],
])('the path of %j from %j is %j', (path, base, relative) => {
  expect(relativePath(path, base, '/work')).toBe(relative)
})
