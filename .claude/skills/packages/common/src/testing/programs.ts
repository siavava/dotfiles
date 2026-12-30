/** The run of a program in a test. */
import { spawnSync, type StdioOptions } from 'node:child_process'
import { closeSync, openSync, readFileSync } from 'node:fs'
import { constants } from 'node:os'

import { chomp } from '../text/index.ts'

/** The longest time of one program, in milliseconds. It is far above each one. */
const LONGEST = 120_000

/** Variables for a program. `undefined` removes a variable. */
export type Env = Record<string, string | undefined>

/** What a program printed, and its exit code. */
export interface Ended {
  code: number | null
  stdout: string
  stderr: string
}

/** The options of `runProgram`. */
export interface ProgramOptions {
  /** The text on stdin. The default is none. */
  input?: string | Uint8Array
  /** `'latin1'` keeps each byte as one character. The default is `'utf8'`. */
  encoding?: 'utf8' | 'latin1'
}

function start(
  command: readonly string[],
  env: Env,
  cwd: string | undefined,
  stdio: StdioOptions,
  input?: string | Uint8Array,
) {
  const [program = '', ...args] = command
  const all = Object.entries({ ...process.env, ...env })

  const result = spawnSync(program, args, {
    cwd,
    env: Object.fromEntries(all.filter(([, value]) => value !== undefined)),
    stdio,
    input,
    timeout: LONGEST,
  })

  if (result.error) {
    throw result.error
  }

  // A shell shows a signal as 128 and its number.
  const { signal, status, stdout, stderr } = result
  return { code: signal ? 128 + constants.signals[signal] : status, stdout, stderr }
}

/** Runs a program and returns what it printed. */
export function runProgram(
  command: readonly string[],
  env: Env = {},
  cwd?: string,
  { input, encoding = 'utf8' }: ProgramOptions = {},
): Ended {
  const stdin = input === undefined ? 'ignore' : 'pipe'
  const { code, stdout, stderr } = start(
    command,
    env,
    cwd,
    [stdin, 'pipe', 'pipe'],
    input,
  )

  return {
    code,
    stdout: stdout.toString(encoding),
    stderr: stderr.toString(encoding),
  }
}

/** Runs a program that must end well, and returns its stdout. */
export function mustRun(
  command: readonly string[],
  env: Env = {},
  cwd?: string,
): string {
  const { code, stdout, stderr } = runProgram(command, env, cwd)

  if (code !== 0) {
    throw new Error(`${command.join(' ')}: ${stdout}${stderr}`)
  }

  return chomp(stdout)
}

/**
 * Runs a program with stdout and stderr in one file, so that their order stays.
 * Returns the exit code and the text of the file.
 */
export function runMerged(
  command: readonly string[],
  env: Env,
  path: string,
): { code: number | null, output: string } {
  const file = openSync(path, 'w')

  try {
    const { code } = start(command, env, undefined, ['ignore', file, file])
    return { code, output: chomp(readFileSync(path, 'utf8')) }
  } finally {
    closeSync(file)
  }
}
