import { expect, test } from 'bun:test'

import { freeGib, freeText, fullGib, shortGib } from '../../src/files/index.ts'
import { holdOutput } from '../../src/output/index.ts'

test('the free space has a fraction, and a wrong path gives an error', () => {
  expect(freeGib('/')).toBeGreaterThan(0)
  expect(freeText('/')).toMatch(/^\d+$/)

  const output = holdOutput('merged')
  expect(freeGib('/no/such', output)).toBeNaN()
  expect(output.text()).toBe('df: /no/such: No such file or directory\n')
})

test('a text never shows more space than there is', () => {
  expect([2.99, 0, Number.NaN].map(fullGib)).toEqual(['2', '0', ''])
  expect([2.79, 2, 1.999].map(shortGib)).toEqual(['2.7', '2', '1.9'])
})
