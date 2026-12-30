import { expect, test } from 'bun:test'

import { countLines, countLinesDown } from '#pr'

test('a count has four places, and 1000 has no space before it', () => {
  expect(countLines(['b', 'a', 'b'])).toEqual([' 1 a', ' 2 b'])
  expect(countLinesDown(['b', 'c', 'a', 'c'])).toEqual([' 2 c', ' 1 b', ' 1 a'])
  expect(countLines(Array(1000).fill('a  b'))).toEqual(['1000 a b'])
})
