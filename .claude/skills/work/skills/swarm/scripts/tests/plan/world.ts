/** The files of a test of plan.ts, and a run of the script on them. */
import { expect } from 'bun:test'
import { mkdirSync, rmSync } from 'node:fs'

import {
  BUN_LINE,
  filesBelow,
  putFile,
  putProgram,
  runProgram,
  type Ended,
} from '@skills/common/testing'

import { SCRIPTS } from '#sibling'

import { changed, makeFixture, type Fixture } from '../support/fixture.ts'

export const NEW = `${SCRIPTS}/plan.ts`

/**
 * A stand-in for gh. It writes down its arguments and answers for each
 * repository from the files `<name>.json`, `<name>.err` and `<name>.code`.
 */
const GH = `${BUN_LINE}
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const args = process.argv.slice(2)
const place = process.env.ANSWERS + '/' + args[3].split('/').at(-1)
const read = end => existsSync(place + end) ? readFileSync(place + end, 'utf8') : ''

writeFileSync(place + '.calls', args.map(text => text + '\\n').join(''))
process.stderr.write(read('.err'))
process.stdout.write(read('.json'))
process.exitCode = Number(read('.code'))
`

/** A package of the test plan, or a wrong value in its place. */
export type Entry = Record<string, unknown>

/** The files of a case. A text goes to its file as it is. */
export interface Files {
  packages?: string | Record<string, unknown>
  state?: string | Record<string, unknown>
  ledger?: string | Uint8Array | null
  /** Changes of the configuration, by place. */
  config?: Record<string, unknown>
  /** More files, by their path below the root. */
  more?: Record<string, string>
  /** The ids that have no scope file. */
  noScope?: string[]
  /** False leaves out the state folder. */
  stateFolder?: boolean
}

/** What a run of plan did. */
export interface Result extends Ended {
  /** The text of each file, by its path below the root. */
  files: Record<string, string>
  /** The same files before the run. */
  before: Record<string, string>
}

export const LEDGER = '# Operator ledger\n- 2026-01-02 03:04 started\n'

function textOf(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value)
}

/** Returns the names of the packages, also for a file that is no object. */
function idsIn(packages: Files['packages']): string[] {
  return typeof packages === 'object' ? Object.keys(packages) : []
}

/** Makes a fresh copy of the files below the root. */
function build(root: string, files: Files): void {
  rmSync(root, { recursive: true, force: true })
  let fixture: Fixture = makeFixture(root)
  const notes = `${root}/notes`

  for (const [place, value] of Object.entries(files.config ?? {})) {
    fixture = changed(fixture, place, value)
  }

  putFile(`${notes}/swarm.json`, JSON.stringify(fixture))
  putFile(`${notes}/packages.json`, textOf(files.packages ?? {}))
  putFile(`${notes}/OPERATOR.md`, files.ledger ?? LEDGER)

  if (files.ledger === null) {
    rmSync(`${notes}/OPERATOR.md`)
  }

  if (files.stateFolder !== false) {
    mkdirSync(`${notes}/state`)
  }

  if (files.state !== undefined) {
    putFile(`${notes}/state/state.json`, textOf(files.state))
  }

  for (const id of idsIn(files.packages)) {
    if (!files.noScope?.includes(id) && !id.includes('/')) {
      putFile(`${notes}/scopes/${id}.txt`, 'scope')
    }
  }

  putProgram(`${root}/bin/gh`, GH)
  mkdirSync(`${root}/answers`)

  for (const [path, text] of Object.entries(files.more ?? {})) {
    putFile(`${root}/${path}`, text)
  }
}

/** Masks the time in the last ledger line when the run added that line. */
function maskTime(files: Record<string, string>, before: string | undefined): void {
  const ledger = files['notes/OPERATOR.md']

  if (ledger !== undefined && before !== undefined && ledger !== before) {
    expect(ledger).toStartWith(before)
    files['notes/OPERATOR.md'] = before + ledger
      .slice(before.length)
      .replace(/^- \d{4}-\d\d-\d\d \d\d:\d\d /, '- <time> ')
  }
}

/** Builds the files and runs a command on them. */
export function runSide(
  root: string,
  command: string[],
  files: Files,
  env: Record<string, string>,
): Result {
  build(root, files)
  const before = filesBelow(root, 'latin1')
  const ended = runProgram(command, {
    SWARM_CONFIG: `${root}/notes/swarm.json`,
    ANSWERS: `${root}/answers`,
    PATH: `${root}/bin:${process.env.PATH}`,
    ...env,
  })
  const after = filesBelow(root, 'latin1')
  maskTime(after, before['notes/OPERATOR.md'])
  return { ...ended, files: after, before }
}
