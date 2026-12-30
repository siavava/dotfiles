/** The commands of `ledger.ts`. */
import { Stop, terminal } from '@skills/common/output'
import { splitWords, utcMinute } from '@skills/common/text'

import { checkStall } from '#stall'

import {
  cellText,
  COLUMNS,
  handleOf,
  rowOf,
  rowText,
  sessionCell,
} from './file.ts'
import type { Column, Ledger, Row } from './file.ts'

const STATES = [
  'starting',
  'working',
  'NEEDS USER',
  'BLOCKED',
  'READY FOR PR',
  'PR open',
  'merged',
  'pushed',
  'DONE',
  'stalled',
]

/** The columns that `set` can write. The handle makes the session cell. */
const VALUES = COLUMNS.filter(column => column !== 'session')

type Key = Exclude<Column, 'session'> | 'id' | 'wt' | 'log'
type Given = Partial<Record<Key, string>>

export function init(ledger: Ledger, label: string | undefined): void {
  if (ledger.exists()) {
    throw new Stop(1, `${ledger.path} exists`, 'stderr')
  }

  if (label !== undefined) {
    ledger.title += ` ${label}`
  }

  ledger.write()
  terminal.say(ledger.path)
}

/** Adds or changes one row, and prints only that row. */
export function setRow(ledger: Ledger, name: string, pairs: string[]): void {
  const handle = splitWords(name).join(' ')
  const given = readPairs(pairs)
  checkRowState(given.state)

  const row = ledger.find(handle) ?? addRow(ledger, handle)
  fillRow(row, handle, given)

  if (given.wt !== undefined) {
    ledger.setWorktree(handle, given.wt)
  }

  if (given.log !== undefined) {
    ledger.addLog(`${handle}: ${given.log}`)
  }

  ledger.write()
  terminal.say(rowText(row))
}

/** Reads the "key=value" arguments of `set`. */
function readPairs(pairs: string[]): Given {
  const given: Given = {}

  for (const pair of pairs) {
    const equals = pair.indexOf('=')
    const key = pair.slice(0, Math.max(equals, 0))

    if (!isKey(key)) {
      throw new Stop(1, `unknown key in '${pair}'`, 'stderr')
    }

    given[key] = pair.slice(equals + 1)
  }

  return given
}

function isKey(text: string): text is Key {
  return [...VALUES, 'id', 'wt', 'log'].includes(text)
}

function checkRowState(state: string | undefined): void {
  if (state !== undefined && !STATES.includes(state)) {
    throw new Stop(
      1,
      `unknown state '${state}'. Use one of: ${STATES.join(', ')}`,
      'stderr',
    )
  }
}

function addRow(ledger: Ledger, handle: string): Row {
  const row = rowOf([sessionCell(handle)])
  row.state = 'starting'
  row.at = utcMinute()
  ledger.rows.push(row)

  return row
}

/** A new state sets the time of the report, unless the caller gives it. */
function fillRow(row: Row, handle: string, given: Given): void {
  if (given.id !== undefined) {
    row.session = sessionCell(handle, splitWords(given.id).join(' '))
  }

  if (given.state !== undefined && given.state !== row.state) {
    row.at = utcMinute()
  }

  for (const column of VALUES) {
    const value = given[column]

    if (value !== undefined) {
      row[column] = cellText(value)
    }
  }
}

/** Prints each active session that needs a look, and why. */
export async function stalls(ledger: Ledger): Promise<void> {
  const paths = ledger.worktrees()
  let found = false

  for (const row of ledger.rows) {
    const handle = handleOf(row.session)

    if (!isActive(row)) {
      continue
    }

    const fault = await checkStall(paths.get(handle) ?? '')

    if (fault !== undefined) {
      found = true
      terminal.say(`${handle}: ${fault}`)
    }
  }

  if (!found) {
    terminal.say('no stall')
  }
}

function isActive(row: Row): boolean {
  return row.state === 'starting' || row.state === 'working'
}
