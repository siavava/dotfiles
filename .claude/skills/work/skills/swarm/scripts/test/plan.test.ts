import { afterAll, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'

import { namesPackage } from '../lib/plan-audit.ts'
import { compareChains } from '../lib/plan-order.ts'
import {
  ancestors,
  findCycle,
  fixedPart,
  isGate,
  needsOf,
  onBranch,
  overlapFaults,
  sharedPaths,
  type Package,
  type Packages,
} from '../lib/plan-packages.ts'
import {
  fullMatch,
  general,
  isEmpty,
  joinTexts,
  shown,
} from '../lib/plan-values.ts'
import { readState, writeState } from '../lib/plan-state.ts'
import { makeFolder, removeFolder } from './helpers.ts'

const folder = makeFolder()

afterAll(() => removeFolder(folder))

function packagesOf(entries: Record<string, Package>): Packages {
  return new Map(Object.entries(entries))
}

describe('values that show in the output', () => {
  test('a full match', () => {
    expect(fullMatch('a|b', 'b')).toBe(true)
    expect(fullMatch('a|b', 'b\n')).toBe(false)
  })

  test('values', () => {
    expect([undefined, null, true, false, 'a', 2].map(shown))
      .toEqual(['None', 'None', 'True', 'False', 'a', '2'])
    expect([undefined, null, '', 0, [], {}, false].every(isEmpty)).toBe(true)
    expect(['a', 1, [0], { a: 1 }, true].some(isEmpty)).toBe(false)
    expect(joinTexts(['a', 'b'], ', ')).toBe('a, b')
    expect(() => joinTexts([1], ' ')).toThrow(TypeError)
  })

  test.each([
    [0, '0'],
    [8, '8'],
    [2.5, '2.5'],
    [0.1 + 0.2, '0.3'],
    [100000, '100000'],
    [1000000, '1e+06'],
    [1234567, '1.23457e+06'],
    [999999.7, '1e+06'],
    [0.0001, '0.0001'],
    [0.00001234, '1.234e-05'],
    [-3, '-3'],
    [1e100, '1e+100'],
  ])('the general form of %p', (number, text) => {
    expect(general(number)).toBe(text)
  })
})

describe('packages', () => {
  const packages = packagesOf({
    A: { repo: 'api', slug: 'a', owns: ['src/**'] },
    B: { repo: 'api', slug: 'b', needs: ['A', 'USER:x'], owns: ['src/b'] },
    C: { repo: 'api', slug: 'b', needs: ['B'], owns: ['src/b'] },
    D: { repo: 'api', slug: 'd', owns: ['src/b'] },
    E: { repo: 'web', slug: 'd', owns: ['src/b'] },
  })

  test('gates, waits and branches', () => {
    expect(isGate('USER:x')).toBe(true)
    expect(isGate('A')).toBe(false)
    expect(needsOf(undefined)).toEqual([])
    expect(onBranch(packages, 'api', 'b')).toEqual(['B', 'C'])
    expect(ancestors(packages, 'C')).toEqual(new Set(['B', 'A', 'USER:x']))
  })

  test('cycles', () => {
    expect(findCycle(packages)).toEqual([])
    expect(findCycle(packagesOf({
      A: { needs: ['B'] },
      B: { needs: ['C'] },
      C: { needs: ['B'] },
    }))).toEqual(['B', 'C', 'B'])
  })

  test('paths', () => {
    expect(['a/*', 'a?', 'a[b]', '{a}', 'a'].map(fixedPart))
      .toEqual(['a/', 'a', 'a', '', 'a'])
    expect(sharedPaths({ owns: ['a/**', 'b'] }, { owns: ['a/c', 'b'] }))
      .toEqual(['a/** ~ a/c', 'b'])
  })

  test('overlaps', () => {
    expect(overlapFaults(packages, new Map([['C', 'x']]))).toEqual([
      'A and D can run together and own src/** ~ src/b',
      'B and D can run together and own src/b',
    ])
  })
})

test('chains compare by hours, then by ids', () => {
  const chain = (hours: number, ...names: string[]) => ({ hours, names })
  expect(compareChains(chain(2, 'A'), chain(1, 'B'))).toBeGreaterThan(0)
  expect(compareChains(chain(1, 'A'), chain(1, 'B'))).toBeLessThan(0)
  expect(compareChains(chain(1, 'A', 'B'), chain(1, 'A'))).toBeGreaterThan(0)
  expect(compareChains(chain(1, 'A'), chain(1, 'A', 'B'))).toBeLessThan(0)
  expect(compareChains(chain(1, 'A'), chain(1, 'A'))).toBe(0)
})

test('an id is a word of its own', () => {
  expect(namesPackage('Holds A1.', 'A1')).toBe(true)
  expect(namesPackage('A12 A1-x xA1 A1_', 'A1')).toBe(false)
  expect(namesPackage('Ax1', 'A.1')).toBe(false)
})

describe('state', () => {
  test('a write keeps other fields and leaves no temporary file', () => {
    const config = { state: `${folder}/state` }
    const state = readState(config)
    state.others.set('x', 1)
    state.merged.set('12', 'api#1')
    writeState(config, state)

    expect(readState(config)).toEqual(state)
    expect([...new Bun.Glob('*').scanSync(config.state)]).toEqual(['state.json'])
    expect(readFileSync(`${config.state}/state.json`, 'utf8')).toEndWith(' "x": 1\n}')
  })
})
