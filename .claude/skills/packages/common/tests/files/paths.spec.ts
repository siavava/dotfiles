import { expect, test } from 'bun:test'

import { expandUser, holds, realPath } from '../../src/files/index.ts'

test('paths', () => {
  expect(expandUser('~/x')).toBe(`${process.env.HOME}/x`)
  expect(expandUser('a/~')).toBe('a/~')
  expect(realPath('/no/../such//x/')).toBe('/such/x')
  expect(holds('/a/b', '/A/b/c')).toBe(true)
  expect(holds('/a/b', '/a/bc')).toBe(false)
  expect(holds('/', '/a')).toBe(true)
})
