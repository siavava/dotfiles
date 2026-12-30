/** The files of a test of plan.ts, and a run of the script on them. */
import { expect } from 'bun:test'
import {
  chmodSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname } from 'node:path'

import {
  changed,
  makeFixture,
  runProgram,
  SCRIPTS,
  type Ended,
  type Fixture,
} from './helpers.ts'

export const NEW = `${SCRIPTS}/plan.ts`

/**
 * A stand-in for gh. It writes down its arguments and answers for each
 * repository from the files `<name>.json`, `<name>.err` and `<name>.code`.
 */
const GH = `#!/usr/bin/env -S bun --no-env-file --config=/dev/null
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

function put(path: string, content: string | Uint8Array): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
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

  put(`${notes}/swarm.json`, JSON.stringify(fixture))
  put(`${notes}/packages.json`, textOf(files.packages ?? {}))
  put(`${notes}/OPERATOR.md`, files.ledger ?? LEDGER)

  if (files.ledger === null) {
    rmSync(`${notes}/OPERATOR.md`)
  }

  if (files.stateFolder !== false) {
    mkdirSync(`${notes}/state`)
  }

  if (files.state !== undefined) {
    put(`${notes}/state/state.json`, textOf(files.state))
  }

  for (const id of idsIn(files.packages)) {
    if (!files.noScope?.includes(id) && !id.includes('/')) {
      put(`${notes}/scopes/${id}.txt`, 'scope')
    }
  }

  put(`${root}/bin/gh`, GH)
  chmodSync(`${root}/bin/gh`, 0o755)
  mkdirSync(`${root}/answers`)

  for (const [path, text] of Object.entries(files.more ?? {})) {
    put(`${root}/${path}`, text)
  }
}

function filesBelow(root: string): Record<string, string> {
  const paths = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => `${entry.parentPath}/${entry.name}`)
    .sort()

  return Object.fromEntries(
    paths.map(path => [path.slice(root.length + 1), readFileSync(path, 'latin1')]),
  )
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
  const before = filesBelow(root)
  const ended = runProgram(command, {
    SWARM_CONFIG: `${root}/notes/swarm.json`,
    ANSWERS: `${root}/answers`,
    PATH: `${root}/bin:${process.env.PATH}`,
    ...env,
  })
  const after = filesBelow(root)
  maskTime(after, before['notes/OPERATOR.md'])
  return { ...ended, files: after, before }
}
