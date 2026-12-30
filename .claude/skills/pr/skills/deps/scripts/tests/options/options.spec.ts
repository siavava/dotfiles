import { expect, test } from 'bun:test'

import { readOptions } from '#options'

test.each([
  [
    ['-c', ' a, b ', '-t', 'x y', '1|a', '2|b'],
    ['a', 'b'],
    'x y',
    ['1|a', '2|b'],
  ],
  [['-ca', '-tb', '1'], ['a'], 'b', ['1']],
  [['-c', '--', '--', '-t'], ['--'], '', ['-t']],
  [['1', '-c', 'a'], ['check'], '', ['1', '-c', 'a']],
])('the options %j', (args, checks, trailer, specs) => {
  expect(readOptions(args)).toEqual({ checks, trailer, specs })
})

test.each([
  [['-x', '1'], 'illegal option -- x'],
  [['-c', '', '1'], 'empty check name'],
  [['-c', 'a, ', '1'], 'empty check name'],
])('the options %j are refused', (args, message) => {
  expect(() => readOptions(args)).toThrow(message)
})
