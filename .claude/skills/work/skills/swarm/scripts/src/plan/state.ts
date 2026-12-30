/** The state of a swarm: its files, the ledger lines that hold it, the plan. */
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs'

import { osErrorText, readText } from '@skills/common/files'
import {
  JsonError,
  readOrdered,
  sortedJson,
  type Json,
  type JsonMap,
} from '@skills/common/json'
import { fail, Stop } from '@skills/common/output'
import { NOT_SPACE, splitLines, splitWords } from '@skills/common/text'

import type { Config } from '#config'
import { logLine } from '#ledger'

import { readPackages, type Packages } from './packages.ts'
import { WORD } from './values.ts'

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

/** Stops when the state file is there and its text is wrong. */
function failBroken(path: string, why: string): never {
  fail(`${path} is broken: ${why}. Move it to another place, run `
    + 'plan.ts restore, then plan.ts audit')
}

/** Reads the value of the state file, or stops when it holds no JSON. */
function readStateFile(path: string): Json {
  try {
    return readOrdered(path)
  } catch (error) {
    if (error instanceof JsonError) {
      failBroken(path, error.message)
    }

    throw error
  }
}

/** Returns one part of the state file, or stops when it is no object. */
function part(path: string, value: Json | undefined, field: string): JsonMap {
  if (!(value instanceof Map)) {
    failBroken(path, `no object "${field}"`)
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
    part(path, readStateFile(path), 'state'),
  )

  return {
    launched: part(path, launched, 'launched') as Map<string, string>,
    merged: part(path, merged, 'merged') as Map<string, string>,
    ...(slots !== undefined && {
      slots: part(path, slots, 'slots') as Map<string, number>,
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

/** Adds a run to the list. `writeState` makes the folder. */
export function addRun(config: Pick<Config, 'state'>, run: string): void {
  appendFileSync(runsPath(config), `${run}\n`)
}

/** Returns the text of the ledger. Stops when there is no ledger. */
function ledgerText(config: Pick<Config, 'ledger'>): string {
  try {
    return readText(config.ledger)
  } catch (error) {
    if (error instanceof TypeError) {
      throw error
    }

    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      fail(`the ledger ${config.ledger} does not exist. phases/setup.md tells `
        + 'when to make it')
    }

    fail(`the ledger: ${osErrorText(error, config.ledger)}`)
  }
}

/** Returns the lines of the ledger. Stops when there is no ledger. */
export function ledgerLines(config: Pick<Config, 'ledger'>): string[] {
  return splitLines(ledgerText(config))
}

/** Adds a line to the ledger with the UTC time, or stops. */
export function writeLedger(config: Pick<Config, 'ledger'>, text: string): void {
  if (!logLine(config, text)) {
    throw new Stop(1)
  }
}

/**
 * Returns what a ledger line tells about the state, or null. Throws a
 * `SyntaxError` for a broken answer.
 */
function ledgerEntry(line: string): LedgerEntry | null {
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

/** Returns the entry of a ledger line, or stops with its number and its text. */
function entryOrStop(path: string, line: string, number: number): LedgerEntry | null {
  try {
    return ledgerEntry(line)
  } catch (error) {
    if (error instanceof SyntaxError) {
      fail(`line ${number} of the ledger ${path} is a broken answer. Correct it, `
        + `then run plan.ts restore again: ${line}`)
    }

    throw error
  }
}

/**
 * Returns the deliveries and the answers of the ledger, in its order. The number
 * of a line counts line feeds only, as an editor does.
 */
export function ledgerEntries({ ledger }: Pick<Config, 'ledger'>): LedgerEntry[] {
  return ledgerText({ ledger })
    .split('\n')
    .flatMap((row, index) =>
      splitLines(row).map(line => entryOrStop(ledger, line, index + 1)))
    .filter(entry => entry !== null)
}

/**
 * Returns the last delivery of each package in the ledger. Only the delivery
 * lines count, so a wrong byte or a broken answer in the file does not matter.
 */
export function loggedDeliveries(
  config: Pick<Config, 'ledger'>,
): Map<string, string> {
  const found = new Map<string, string>()

  if (!existsSync(config.ledger)) {
    return found
  }

  for (const line of splitLines(readFileSync(config.ledger, 'utf8'))) {
    const [, source = '', names = ''] = DELIVERED.exec(line) ?? []

    for (const name of splitWords(names)) {
      found.set(name, source)
    }
  }

  return found
}

/** Tells if a ledger line holds a part of the state. */
function holdsState(line: string): boolean {
  return DELIVERED.test(line) || ANSWERED.test(line)
}

/**
 * Returns what shows an earlier swarm, or an empty text for a new one. The list
 * of runs shows a start also when it is empty, because `agents.ts ended` takes
 * each run off it. A worktree shows nothing: the setup makes one before the
 * first start.
 */
function earlierSwarm(config: Pick<Config, 'ledger' | 'state'>): string {
  if (ledgerLines(config).some(holdsState)) {
    return 'the ledger holds merges or answers'
  }

  const runs = runsPath(config)
  return existsSync(runs) ? `${runs} shows an earlier start` : ''
}

/**
 * Stops when the state file is lost. Packages that merged or started would look
 * ready.
 */
export function requireState(config: Pick<Config, 'ledger' | 'state'>): void {
  const path = statePath(config)
  const sign = existsSync(path) ? '' : earlierSwarm(config)

  if (sign !== '') {
    fail(`${path} is lost, and ${sign}. Run plan.ts restore, then plan.ts audit`)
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
