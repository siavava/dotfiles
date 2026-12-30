import { afterAll, expect, test } from 'bun:test'
import { readFileSync, writeFileSync } from 'node:fs'

import { holdOutput } from '@skills/common/output'
import { makeFolder, removeFolder } from '@skills/common/testing'

import { logLine } from '#ledger'

const root = makeFolder()
afterAll(() => removeFolder(root))

test('the ledger', () => {
  const ledger = `${root}/ledger.md`
  writeFileSync(ledger, '# Ledger\n')
  expect(logLine({ ledger }, 'merged api#1 \\n -e')).toBe(true)
  expect(readFileSync(ledger, 'utf8'))
    .toMatch(/^# Ledger\n- \d{4}-\d\d-\d\d \d\d:\d\d merged api#1 \\n -e\n$/)

  const output = holdOutput('merged')
  expect(logLine({ ledger: `${root}/no/file` }, 'x', output)).toBe(false)
  expect(output.text()).toContain('No such file or directory')
})
