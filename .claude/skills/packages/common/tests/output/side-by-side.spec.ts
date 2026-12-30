import { expect, test } from 'bun:test'

import { fail, holdOutput, sideBySide } from '../../src/output/index.ts'

test('side by side keeps the order and gives 1 for a failed call', async () => {
  const errors = holdOutput('merged')
  const work = async (item: number, output: { say(line: string): void }) => {
    await Bun.sleep(item * 20)
    output.say(`item ${item}`)

    if (item === 2) {
      fail('two')
    }
  }

  expect(await sideBySide([3, 1], work)).toEqual({ code: 0, text: 'item 3\nitem 1\n' })
  expect(await sideBySide([3, 2, 1], work, errors))
    .toEqual({ code: 1, text: 'item 3\nitem 2\nitem 1\n' })
  expect(errors.text()).toBe('config: two\n')
  expect((await sideBySide([2, 1], work, 'merged')).text)
    .toBe('item 2\nconfig: two\nitem 1\n')
  expect(await sideBySide([], work)).toEqual({ code: 0, text: '' })
})
