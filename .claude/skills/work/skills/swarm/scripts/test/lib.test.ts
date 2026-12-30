import { afterAll, expect, test } from 'bun:test'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

import { loadConfig, namesOf, openConfig, useRepo, wordsOf } from '../lib/config.ts'
import { freeGib } from '../lib/disk.ts'
import { ledgerTime, logLine } from '../lib/ledger.ts'
import { holdOutput } from '../lib/output.ts'
import { sideBySide } from '../lib/parallel.ts'
import { expandUser, holds, realPath } from '../lib/paths.ts'
import { checkSlug, isSlug } from '../lib/slug.ts'
import { fail, inSubshell, Stop } from '../lib/stop.ts'
import { headerText, usage, usageLines } from '../lib/usage.ts'
import { makeFixture, makeFolder, removeFolder } from './helpers.ts'

const root = makeFolder()
afterAll(() => removeFolder(root))

test('slugs', () => {
  for (const good of ['a', 'A-1.b_c', '_x', '7']) {
    expect(isSlug(good)).toBe(true)
  }

  for (const bad of ['', '.a', '-a', 'a/b', 'a b', 'é', 'a\n']) {
    expect(isSlug(bad)).toBe(false)
  }

  expect(() => checkSlug('../x')).toThrow("STOP: '../x' is not a slug")
})

test('the free space is a whole number, and a wrong path gives an error', () => {
  expect(freeGib('/')).toBeGreaterThan(0)
  expect(Number.isInteger(freeGib('/'))).toBe(true)

  const output = holdOutput('merged')
  expect(freeGib('/no/such', output)).toBeNaN()
  expect(output.text()).toBe('df: /no/such: No such file or directory\n')
})

test('the ledger', () => {
  const ledger = `${root}/ledger.md`
  writeFileSync(ledger, '# Ledger\n')
  expect(ledgerTime(new Date('2026-01-02T03:04:59Z'))).toBe('2026-01-02 03:04')
  expect(logLine({ ledger }, 'merged api#1 \\n -e')).toBe(true)
  expect(readFileSync(ledger, 'utf8'))
    .toMatch(/^# Ledger\n- \d{4}-\d\d-\d\d \d\d:\d\d merged api#1 \\n -e\n$/)

  const output = holdOutput('merged')
  expect(logLine({ ledger: `${root}/no/file` }, 'x', output)).toBe(false)
  expect(output.text()).toContain('No such file or directory')
})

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
  expect(usageLines('no header')).toEqual([])

  const file = `${root}/entry.ts`
  writeFileSync(file, HEADER)
  expect(() => usage(file)).toThrow('# usage: pr.ts watch')
  expect(headerText(file)).toEndWith('\nwatch  Waits.\n       more of it\n')
})

test('a space divides build output, but not the name of a section', () => {
  expect(wordsOf(['dist build', ' target '])).toEqual(['dist', 'build', 'target'])
  expect(namesOf(['Test plan', ' Why ', ''])).toEqual(['Test plan', 'Why'])
})

test('paths', () => {
  expect(expandUser('~/x')).toBe(`${process.env.HOME}/x`)
  expect(expandUser('a/~')).toBe('a/~')
  expect(realPath('/no/../such//x/')).toBe('/such/x')
  expect(holds('/a/b', '/A/b/c')).toBe(true)
  expect(holds('/a/b', '/a/bc')).toBe(false)
  expect(holds('/', '/a')).toBe(true)
})

test('openConfig and useRepo make their folders', () => {
  const fixture = makeFixture(root)
  const before = process.env.SWARM_CONFIG
  process.env.SWARM_CONFIG = `${root}/notes/swarm.json`
  writeFileSync(process.env.SWARM_CONFIG, JSON.stringify(fixture))

  try {
    const loaded = loadConfig()
    expect(existsSync(fixture.scratch)).toBe(false)
    expect(openConfig()).toEqual(loaded)
    expect(existsSync(fixture.scratch)).toBe(true)

    const repo = useRepo(loaded, 'api')
    expect(repo.messages).toBe(`${fixture.state}/msgs/api`)
    expect(existsSync(repo.messages)).toBe(true)
    expect(repo.base).toBe('main')
    expect(() => useRepo(loaded, 'constructor'))
      .toThrow('config: no repository "constructor" in the configuration')
  } finally {
    if (before === undefined) {
      delete process.env.SWARM_CONFIG
    } else {
      process.env.SWARM_CONFIG = before
    }
  }
})
