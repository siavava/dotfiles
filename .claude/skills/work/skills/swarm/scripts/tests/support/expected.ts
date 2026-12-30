/**
 * Expected values in readable files. `Expected` compares the results of a test
 * file with `<module>/expected/<name>.json`. To record that file again, run all
 * tests of the file with `RECORD_EXPECTED=1`, and read the difference before you
 * keep it.
 */
import { expect } from 'bun:test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { SCRIPTS } from '#sibling'

const RECORDS = process.env.RECORD_EXPECTED === '1'
const TESTS = join(import.meta.dir, '..')

/** The widest array or object that stays on one line of the file. */
const WIDTH = 100

/** Returns a value as JSON, with each short array and object on one line. */
export function pretty(value: unknown, indent = ''): string {
  const flat = JSON.stringify(value)

  if (typeof value !== 'object' || value === null) {
    return flat
  }

  const isRow = Array.isArray(value) && !value.some(isFilledObject)

  if (flat === '[]' || flat === '{}' || (isRow && indent.length + flat.length <= WIDTH)) {
    return flat
  }

  const inner = `${indent}  `
  const [open, close] = Array.isArray(value) ? '[]' : '{}'
  const items = Array.isArray(value)
    ? value.map(item => pretty(item, inner))
    : Object.entries(value).map(
      ([key, item]) => `${JSON.stringify(key)}: ${pretty(item, inner)}`,
    )

  return `${open}\n${inner}${items.join(`,\n${inner}`)}\n${indent}${close}`
}

function isFilledObject(value: unknown): boolean {
  return typeof value === 'object'
    && value !== null
    && !Array.isArray(value)
    && Object.keys(value).length > 0
}

/** The expected values of one test file: a list of results for each test. */
export class Expected {
  private readonly path: string
  private readonly values: Record<string, unknown[]>
  private readonly counts = new Map<string, number>()

  constructor(module: string, name = 'script') {
    this.path = `${TESTS}/${module}/expected/${name}.json`
    this.values = RECORDS ? {} : JSON.parse(readFileSync(this.path, 'utf8'))
  }

  /** Compares the next result of a test. A result with no record is a fault. */
  check(test: string, result: unknown): void {
    const index = this.counts.get(test) ?? 0
    const plain = JSON.parse(JSON.stringify(result))
    this.counts.set(test, index + 1)

    if (RECORDS) {
      this.values[test] = [...this.values[test] ?? [], plain]
      return
    }

    const wanted = Object.hasOwn(this.values, test) ? this.values[test] : []
    expect(plain).toEqual(wanted?.[index] ?? `no record ${index} of ${test}`)
  }

  /** Checks that no test lost a result. Call it after all tests of a file. */
  finish(): void {
    if (RECORDS) {
      mkdirSync(dirname(this.path), { recursive: true })
      writeFileSync(this.path, `${pretty(this.values)}\n`)
      return
    }

    for (const [test, count] of this.counts) {
      expect([test, count]).toEqual([test, this.values[test]?.length ?? 0])
    }
  }
}

/** Returns a text as its lines, which are easier to read in JSON. */
export function asLines(text: string): string[] {
  return text === '' ? [] : text.split('\n')
}

/** Replaces the path of the temporary folder and of the scripts with a mark. */
export function markPaths(text: string, root: string): string {
  return text
    .replaceAll(root, '<root>')
    .replaceAll(root.toUpperCase(), '<ROOT>')
    .replaceAll(SCRIPTS, '<scripts>')
}

/** The text of each file, by its path below a folder. */
export type FileTexts = Record<string, string>

/**
 * Returns the files that a run wrote, changed or, with `null`, removed. The
 * clock time gets a mark only in the lines that the run added.
 */
export function changesOf(
  before: FileTexts,
  after: FileTexts,
): Record<string, string | null> {
  const names = [...new Set([...Object.keys(before), ...Object.keys(after)])]

  return Object.fromEntries(names
    .filter(name => before[name] !== after[name])
    .map(name => [name, markTime(before[name] ?? '', after[name])]))
}

function markTime(before: string, after: string | undefined): string | null {
  if (after === undefined) {
    return null
  }

  const kept = after.startsWith(before) ? before : ''
  return kept + after
    .slice(kept.length)
    .replace(/^- \d{4}-\d\d-\d\d \d\d:\d\d /gm, '- <time> ')
}

/** Returns changed files with marks for their paths, as lines. */
export function changesAsLines(
  changes: Record<string, string | null>,
  root: string,
): Record<string, string[] | null> {
  return Object.fromEntries(Object.entries(changes).map(([name, text]) =>
    [name, text === null ? null : asLines(markPaths(text, root))]))
}
