import { expect, test } from 'bun:test'

import { headsIn, proofText, provenTree } from '../lib/join-proof.ts'
import { proveSeconds, splitCall } from '../lib/join-prove.ts'

test('splitCall ends the branches at the first --', () => {
  expect(splitCall(['a', 'b'])).toEqual({ names: ['a', 'b'], command: [] })
  expect(splitCall(['a', '--', 'x', '--', 'y']))
    .toEqual({ names: ['a'], command: ['x', '--', 'y'] })
  expect(splitCall(['a', '--'])).toEqual({ names: ['a'], command: [] })
})

test('the text of a proof, and the tree in it', () => {
  const text = proofText({
    tree: 'aaa',
    base: 'bbb',
    heads: [{ name: 'one', commit: 'ccc' }, { name: 'two', commit: 'ddd' }],
    command: ['make', 'test all'],
  })

  expect(text).toBe('tree aaa\nbase bbb\nbranch one ccc\nbranch two ddd\ncommand make test all\n')
  expect(provenTree(text)).toBe('aaa')
  expect(provenTree('base x\n')).toBe('')
})

test('headsIn leaves out empty rows', () => {
  expect(headsIn('one ccc\n\ntwo ddd\n')).toEqual([
    { name: 'one', commit: 'ccc' },
    { name: 'two', commit: 'ddd' },
  ])
})

test('proveSeconds', () => {
  expect(proveSeconds('')).toBe(3600)
  expect(proveSeconds('2')).toBe(120)
  expect(proveSeconds('0')).toBe(0)
  expect(() => proveSeconds('-1')).toThrow('not a number of minutes')
  expect(() => proveSeconds('word')).toThrow('not a number of minutes')
  expect(() => proveSeconds('1.5')).toThrow('not a number of minutes')
})
