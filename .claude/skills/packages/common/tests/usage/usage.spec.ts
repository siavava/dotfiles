import { afterAll, expect, test } from 'bun:test'

import { WrongInput } from '../../src/output/index.ts'
import { makeFolder, putFile, removeFolder } from '../../src/testing/index.ts'
import { headerText, help, usage, usageLines } from '../../src/usage/index.ts'

const root = makeFolder()
afterAll(() => removeFolder(root))

const HEADER = `#!/usr/bin/env bun
/**
 * usage: pr.ts watch [minutes]
 *        pr.ts ready <file>
 *          a deeper line
 *
 * watch  Waits.
 *        more of it
 */
/** Another comment. */
`

test('the usage text', () => {
  expect(usageLines(HEADER)).toEqual([
    '# usage: pr.ts watch [minutes]',
    '#        pr.ts ready <file>',
  ])
  const later = HEADER.replace(' * usage', ' * What it does.\n *\n * usage')
  expect(usageLines(later)).toEqual(usageLines(HEADER))
  expect(usageLines('no header')).toEqual([])

  const file = `${root}/entry.ts`
  putFile(file, HEADER)
  expect(() => usage(file)).toThrow('# usage: pr.ts watch')
  expect(() => help(file)).toThrow(WrongInput)
  expect(headerText(file)).toEndWith('\nwatch  Waits.\n       more of it\n')
})
