import { expect, test } from 'bun:test'

import { handleOf, sessionCell } from '#ledger'

test.each([
  ['fonts', 'local_1', 'fonts (local_1)'],
  ['fix (menu)', 'local_1', 'fix (menu) (local_1)'],
  ['fix (menu)', undefined, 'fix (menu) (\u2014)'],
  ['fix (menu) now', undefined, 'fix (menu) now'],
])('the handle %j with the id %j has the cell %j', (handle, id, cell) => {
  expect(sessionCell(handle, id)).toBe(cell)
  expect(handleOf(cell)).toBe(handle)
})
