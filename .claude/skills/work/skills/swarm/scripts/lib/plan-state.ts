/** The state of a swarm: its files, the ledger lines that hold it, the plan. */
import { appendFileSync, existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'

import type { Config } from './config.ts'
import { osErrorText, readText } from './files.ts'
import { logLine } from './ledger.ts'
import { readOrdered, sortedJson, type Json, type JsonMap } from './ordered-json.ts'
import { readPackages, type Packages } from './plan-packages.ts'
import { WORD } from './plan-values.ts'
import { fail, Stop } from './stop.ts'
import { NOT_SPACE, splitLines, splitWords } from './text.ts'

/** The launched and merged packages, and the slots of each run. */
export interface State {
  /** The run id of each package that started. */
  launched: Map<string, string>
  /** What delivered a package, or the words of the user for a gate. */
  merged: Map<string, string>
  /** The build slots of each run. A file can have none. */
  slots?: Map<string, number>
  /** Other fields of the file, which a write keeps. */
  others: JsonMap
}

/** All that a command works on. */
export interface Plan {
  config: Config
  packages: Packages
  state: State
}

/** What a ledger line tells about the state. */
export type LedgerEntry =
  | { kind: 'delivery', source: string, names: string[] }
  | { kind: 'answer', gate: string, words: string }

/** The id of a workflow run, as text of an expression. */
export const WF_ID = `wf_[${WORD}-]+`

const TIME = '^- [\\p{Nd}: -]+'

/** The ledger line of a delivery. The landing script also writes this form. */
const DELIVERED = new RegExp(
  `${TIME} (?:merged|delivered) (${NOT_SPACE}+)[^:]*: \\[([^\\]]+)\\]`,
  'u',
)
const ANSWERED = new RegExp(`${TIME} answer (".*"): (".*")$`, 'u')

/** Returns the path of the state file. */
export function statePath(config: Pick<Config, 'state'>): string {
  return `${config.state}/state.json`
}

/** Returns the path of the list of runs. */
export function runsPath(config: Pick<Config, 'state'>): string {
  return `${config.state}/runs.txt`
}

/** Returns one part of the state file, or throws when it is no object. */
function part(value: Json | undefined, field: string): JsonMap {
  if (!(value instanceof Map)) {
    throw new TypeError(`the state file has no object "${field}"`)
  }

  return value
}

/** Reads the state. A swarm with no state file has an empty one. */
export function readState(config: Pick<Config, 'state'>): State {
  const path = statePath(config)

  if (!existsSync(path)) {
    return {
      launched: new Map(),
      merged: new Map(),
      slots: new Map(),
      others: new Map(),
    }
  }

  const { launched, merged, slots, ...others } = Object.fromEntries(
    part(readOrdered(path), 'state'),
  )

  return {
    launched: part(launched, 'launched') as Map<string, string>,
    merged: part(merged, 'merged') as Map<string, string>,
    ...(slots !== undefined && {
      slots: part(slots, 'slots') as Map<string, number>,
    }),
    others: new Map(Object.entries(others)),
  }
}

/** Replaces the state file in one step. */
export function writeState(config: Pick<Config, 'state'>, state: State): void {
  const { others, launched, merged, slots } = state
  const fields: JsonMap = new Map(others)
    .set('launched', launched)
    .set('merged', merged)

  if (slots) {
    fields.set('slots', slots)
  }

  mkdirSync(config.state, { recursive: true })
  const temporary = `${statePath(config)}.${process.pid}`
  writeFileSync(temporary, sortedJson(fields))
  renameSync(temporary, statePath(config))
}

/** Adds a run to the list. The state folder must exist. */
export function addRun(config: Pick<Config, 'state'>, run: string): void {
  appendFileSync(runsPath(config), `${run}\n`)
}

/** Returns the lines of the ledger. Stops when there is no ledger. */
export function ledgerLines(config: Pick<Config, 'ledger'>): string[] {
  try {
    return splitLines(readText(config.ledger))
  } catch (error) {
    if (error instanceof TypeError) {
      throw error
    }

    fail(`the ledger: ${osErrorText(error, config.ledger)}`)
  }
}

/** Adds a line to the ledger with the UTC time, or stops. */
export function writeLedger(config: Pick<Config, 'ledger'>, text: string): void {
  if (!logLine(config, text)) {
    throw new Stop(1)
  }
}

/** Returns what a ledger line tells about the state, or null. */
export function ledgerEntry(line: string): LedgerEntry | null {
  const [, source, names] = DELIVERED.exec(line) ?? []

  if (source !== undefined && names !== undefined) {
    return { kind: 'delivery', source, names: splitWords(names) }
  }

  const [, gate, words] = ANSWERED.exec(line) ?? []

  if (gate !== undefined && words !== undefined) {
    return { kind: 'answer', gate: JSON.parse(gate), words: JSON.parse(words) }
  }

  return null
}

/** Stops when the state file is lost. Merged packages would look ready. */
export function requireState(config: Pick<Config, 'ledger' | 'state'>): void {
  const path = statePath(config)

  if (!existsSync(path) && ledgerLines(config).some(line => DELIVERED.test(line))) {
    fail(`${path} is lost, and the ledger holds merges. Run `
      + 'plan.ts restore, then plan.ts audit')
  }
}

/**
 * Reads the packages and the state. Call `requireState` before you use the
 * state: only `restore` can work without it.
 */
export function openPlan(config: Config): Plan {
  return { config, packages: readPackages(config), state: readState(config) }
}

/** Returns the ids of the packages with no recorded delivery. */
export function leftOf({ packages, state }: Plan): string[] {
  return [...packages.keys()].filter(name => !state.merged.has(name))
}
