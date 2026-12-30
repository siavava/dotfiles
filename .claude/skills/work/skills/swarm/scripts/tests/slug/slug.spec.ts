import { expect, test } from 'bun:test'

import { checkSlug, isSlug } from '#slug'

test('slugs', () => {
  for (const good of ['a', 'A-1.b_c', '_x', '7']) {
    expect(isSlug(good)).toBe(true)
  }

  for (const bad of ['', '.a', '-a', 'a/b', 'a b', 'é', 'a\n']) {
    expect(isSlug(bad)).toBe(false)
  }

  expect(() => checkSlug('../x')).toThrow("STOP: '../x' is not a slug")
})
