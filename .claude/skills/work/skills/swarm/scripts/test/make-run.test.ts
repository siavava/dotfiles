import { describe, expect, test } from 'bun:test'

import { loadConfig, type Config } from '../lib/config.ts'
import { blockOf, chooseSlots, fillTemplate } from '../lib/make-run-file.ts'
import { readOptions, type Options } from '../lib/make-run-options.ts'
import { inOrder, packageBelow, type RunPackage } from '../lib/make-run-packages.ts'
import { holdOutput } from '../lib/output.ts'
import type { Plan } from '../lib/plan-state.ts'
import { Session, started } from './agents-fixture.ts'

const DEFAULTS = { slots: 0, stacked: false, word: '', noBrief: false }

const entry: RunPackage = {
  id: 'A1',
  slug: 'one',
  repo: 'api',
  kind: 'feature',
  stage: 'fresh',
  light: false,
  below: '',
  push: true,
  brief: '',
}

/** Does work with a configuration that has one run with one agent. */
function withConfig(work: (config: Config) => void): void {
  const session = new Session()
  const before = process.env.SWARM_CONFIG
  process.env.SWARM_CONFIG = `${session.notes}/swarm.json`

  try {
    session.lines('wf_one/journal.jsonl', [started('a', 'build A3')])
    work(loadConfig())
  } finally {
    if (before === undefined) {
      delete process.env.SWARM_CONFIG
    } else {
      process.env.SWARM_CONFIG = before
    }

    session.remove()
  }
}

describe('readOptions', () => {
  /** Arguments, and the options that are not the default. */
  const good: [string[], Partial<Options>][] = [
    [['o', 'A', '-1', '-'], { names: ['A', '-1', '-'] }],
    [['-x y', '--x y'], { target: '-x y', names: ['--x y'] }],
    [['o', '--no-brief', 'A'], { noBrief: true, names: ['A'] }],
    [['--st', '', ''], { stacked: true, target: '', names: [''] }],
    [['o', 'A', '--sl=3'], { slots: 3, names: ['A'] }],
    [['--slots= 4 ', 'o', 'A'], { slots: 4, names: ['A'] }],
    [['--slots', '-1', 'o', 'A'], { slots: -1, names: ['A'] }],
    [['o', 'A', '--word=a=b'], { word: 'a=b', names: ['A'] }],
    [['--w', '-x y', 'o', 'A', '--word', 'b'], { word: 'b', names: ['A'] }],
    [['--stacked', '--', '--x', '-y'], { stacked: true, target: '--x', names: ['-y'] }],
    [['o', '--', 'A', '--'], { names: ['A'] }],
  ]

  test.each(good)('reads %j', (args, options) => {
    expect(readOptions(args)).toEqual({ ...DEFAULTS, target: 'o', names: [], ...options })
  })

  const faults: [string[], string][] = [
    [[], 'the following arguments are required: target, names'],
    [['o.js'], 'the following arguments are required: names'],
    [['--s', 'o.js'], 'ambiguous option: --s could match --slots, --stacked'],
    [['o', 'A', '--slots'], 'argument --slots: expected one argument'],
    [['--word', '--', 'o', 'A'], 'argument --word: expected one argument'],
    [['o', 'A', '--slots='], "argument --slots: invalid int value: ''"],
    [['o', 'A', '--slots', 'x'], "argument --slots: invalid int value: 'x'"],
    [['o', 'A', '--stacked=1'], "argument --stacked: ignored explicit argument '1'"],
    [['o', 'A', '-h', '--what'], 'unrecognized arguments: -h --what'],
    [['o', 'A', '--slots', '1', 'B'], 'unrecognized arguments: B'],
    [['o', '-1', '-x', 'A'], 'unrecognized arguments: -x A'],
    [['--=', 'o', 'A'], 'ambiguous option: --= could match --slots, --stacked, --word, --no-brief'],
  ]

  for (const [args, text] of faults) {
    test(`refuses ${args.join(' ')}`, () => {
      expect(() => readOptions(args)).toThrow(text)
    })
  }
})

describe('the packages', () => {
  const plan = {
    packages: new Map([
      ['A1', { repo: 'api', slug: 'one' }],
      ['A2', { repo: 'api', slug: 'two' }],
      ['W1', { repo: 'web', slug: 'site' }],
    ]),
  } as Partial<Plan> as Plan

  test('one stands on the one package that it waits for', () => {
    expect(packageBelow(plan, 'A2', ['A1'])).toBe('one')
    expect(() => packageBelow(plan, 'A2', [])).toThrow('It waits for nothing')
    expect(() => packageBelow(plan, 'A2', ['A1', 'W1'])).toThrow('for A1, W1')
    expect(() => packageBelow(plan, 'A2', ['USER:x'])).toThrow('for USER:x')
    expect(() => packageBelow(plan, 'W1', ['A1'])).toThrow('another repository')
  })

  test('those near their end go first, and others keep their place', () => {
    const items = (['fresh', 'build', 'close', 'fresh', 'review'] as const)
      .map((stage, index) => ({ ...entry, stage, id: `A${index}` }))
    expect(inOrder(items).map(item => item.id)).toEqual(['A2', 'A4', 'A1', 'A0', 'A3'])
  })

  test('the slots are those that no run holds', () => {
    withConfig(config => {
      const plan3 = {
        config,
        state: { slots: new Map([['wf_one', 2]]) },
      } as Partial<Plan> as Plan
      const output = holdOutput()
      expect(chooseSlots(plan3, [entry, entry], 0, output)).toBe(1)
      expect(output.text()).toBe('slots: 2 in all, held: wf_one 1\n')
      expect(() => chooseSlots(plan3, [entry], 2, output)).toThrow('1 slots are free')
      expect(chooseSlots(plan3, [], 2, output)).toBe(0)
    })
  })
})

describe('the run file', () => {
  const template = 'a\n// CONFIG:BEGIN\nold\n// CONFIG:END\nb\n'

  test('holds the facts in the place of the block', () => {
    expect(fillTemplate(template, { text: '$1 $& "é"' })).toBe(
      'a\n// CONFIG:BEGIN\nconst CONFIG = {\n  "text": "$1 $& \\"é\\""\n}\n// CONFIG:END\nb\n',
    )
  })

  test('needs one block', () => {
    expect(() => fillTemplate('none', {})).toThrow('no CONFIG block')
    expect(() => fillTemplate(template + template, {})).toThrow('no CONFIG block')
  })

  test('names only the repositories in use', () => {
    withConfig(config => {
      config.repos.web = config.repos.api!
      expect(blockOf(config, [entry], 1, '/x/../y.json')).toMatchObject({
        configFile: '/y.json',
        heavySlots: 1,
        packages: [entry],
      })
      const { repos } = blockOf(config, [entry], 1, '/y.json') as { repos: object }
      expect(Object.keys(repos)).toEqual(['api'])
    })
  })
})
