import { expect, test } from 'bun:test'

import {
  fail,
  holdOutput,
  inSubshell,
  Stop,
  WrongInput,
} from '../../src/output/index.ts'

test('a stop ends only its subshell', async () => {
  const output = holdOutput('merged')
  expect(await inSubshell(() => { throw new Stop(3) }, output)).toBe(3)
  expect(output.text()).toBe('')
  expect(await inSubshell(() => { throw new Stop(1, 'KEPT') }, output)).toBe(1)
  expect(await inSubshell(() => undefined, output)).toBe(0)
  expect(await inSubshell(() => 4, output)).toBe(4)
  expect(output.text()).toBe('KEPT\n')
  expect(await inSubshell(() => { throw new Error('odd') }, output)).toBe(1)
  expect(output.text()).toContain('odd')
})

test('wrong input is a stop with exit code 2', async () => {
  const output = holdOutput('merged')
  expect(await inSubshell(() => fail('no file'), output)).toBe(2)
  expect(output.text()).toBe('config: no file\n')
  expect(() => fail('x')).toThrow(WrongInput)
  expect(new WrongInput()).toMatchObject({ code: 2, stream: 'stderr' })
})
