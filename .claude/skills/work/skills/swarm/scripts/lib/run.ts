/**
 * The start of other programs. No call can wait for an answer of a person:
 * stdin is empty, and git and gh do not prompt.
 */
import { spawn } from 'node:child_process'
import { constants } from 'node:os'
import type { Readable } from 'node:stream'

import type { Output } from './output.ts'
import { fail } from './stop.ts'

/** Exit code of a program that ended after the limit of time. */
export const TIMED_OUT = 124

/** Seconds between the request to end and the kill. */
const KILL_AFTER = 5

const NO_PROMPT = { GIT_TERMINAL_PROMPT: '0', GH_PROMPT_DISABLED: '1' }

/**
 * Where a stream of a program goes: `'keep'` into the result, `'inherit'` to
 * the terminal, `'drop'` to no place, a number to an open file, or to an
 * `Output` when the program ended. `'merge'` is for stderr only and puts it
 * into stdout of the result, in the order in which the text arrives.
 */
export type Sink = 'keep' | 'inherit' | 'drop' | number | Output

/** The options of `run`. */
export interface RunOptions {
  /** The folder where the program starts. */
  cwd?: string
  /** Variables on top of the environment of this process. */
  env?: Record<string, string>
  /** The limit of time. No value and 0 mean no limit. */
  seconds?: number
  /** Seconds between the request to end and the kill. The default is 5. */
  killAfter?: number
  /** The default is `'keep'`. */
  stdout?: Sink
  /** The default is `'inherit'`. */
  stderr?: Sink | 'merge'
}

/** The result of a program. */
export interface RunResult {
  /**
   * The exit code, as a shell gives it: 128 and the number of a signal that
   * ended the program, 124 when the limit of time ended it, 137 when it had to
   * be killed after that, and 127 when the program does not exist.
   */
  code: number
  /** The text of stdout for `'keep'`, and an empty text for all others. */
  stdout: string
  /** The same for stderr. */
  stderr: string
}

/** Returns a text without the line ends at its end, as `$(…)` does. */
export function chomp(text: string): string {
  return text.replace(/\n+$/, '')
}

function stdioOf(sink: Sink | 'merge'): 'pipe' | 'inherit' | 'ignore' | number {
  if (sink === 'inherit' || typeof sink === 'number') {
    return sink
  }

  return sink === 'drop' ? 'ignore' : 'pipe'
}

/** Sends a signal to a program and to all that it started. */
function signalGroup(pid: number, signal: NodeJS.Signals): void {
  try {
    process.kill(-pid, signal)
  } catch {
    // The group ended before the signal.
  }
}

/** Ends a program after a limit of time. */
class Limit {
  /** The exit code that the limit gives, or null while the time runs. */
  code: number | null = null
  private timer: ReturnType<typeof setTimeout> | undefined

  constructor(pid: number, seconds: number, killAfter: number) {
    if (seconds <= 0) {
      return
    }

    this.timer = setTimeout(() => {
      this.code = TIMED_OUT
      signalGroup(pid, 'SIGTERM')

      this.timer = setTimeout(() => {
        this.code = 128 + constants.signals.SIGKILL
        signalGroup(pid, 'SIGKILL')
      }, killAfter * 1000)
    }, seconds * 1000)
  }

  stop(): void {
    clearTimeout(this.timer)
  }
}

function collect(stream: Readable | null, chunks: Buffer[]): void {
  stream?.on('data', (chunk: Buffer) => chunks.push(chunk))
}

/** Gives the text to an `Output`, and returns what the result keeps. */
function deliver(
  text: string,
  sink: Sink | 'merge',
  write: (output: Output) => (text: string) => void,
): string {
  if (typeof sink === 'object') {
    if (text !== '') {
      write(sink)(text)
    }

    return ''
  }

  return text
}

function exitCode(code: number | null, signal: NodeJS.Signals | null): number {
  return code ?? 128 + (signal ? constants.signals[signal] : 0)
}

/**
 * Runs a program and waits for its end. It does not throw for an exit code. A
 * program with a limit of time gets its own process group, so the signal at
 * the limit also ends what the program started.
 */
export function run(
  command: readonly string[],
  options: RunOptions = {},
): Promise<RunResult> {
  const { seconds = 0, killAfter = KILL_AFTER } = options
  const { stdout = 'keep', stderr = 'inherit' } = options
  const [program = '', ...args] = command
  const out: Buffer[] = []
  const err: Buffer[] = stderr === 'merge' ? out : []

  return new Promise(resolve => {
    const child = spawn(program, args, {
      cwd: options.cwd,
      env: { ...process.env, ...NO_PROMPT, ...options.env },
      stdio: ['ignore', stdioOf(stdout), stdioOf(stderr)],
      detached: seconds > 0,
    })
    const limit = child.pid === undefined
      ? undefined
      : new Limit(child.pid, seconds, killAfter)

    const finish = (code: number): void => {
      limit?.stop()
      const text = Buffer.concat(out).toString()
      const errors = stderr === 'merge' ? '' : Buffer.concat(err).toString()

      resolve({
        code: limit?.code ?? code,
        stdout: deliver(text, stdout, output => output.write),
        stderr: deliver(errors, stderr, output => output.writeError),
      })
    }

    collect(child.stdout, out)
    collect(child.stderr, err)
    child.on('close', (code, signal) => finish(exitCode(code, signal)))
    child.on('error', error => {
      err.push(Buffer.from(`${program}: ${error.message}\n`))
      finish(127)
    })
  })
}

/** Returns a number of seconds from the environment, or its default. */
export function secondsFrom(variable: string, normal: number): number {
  const text = process.env[variable] || String(normal)
  const seconds = Number(text)

  if (text.trim() === '' || !Number.isFinite(seconds) || seconds < 0) {
    fail(`${variable} is not a number of seconds: ${text}`)
  }

  return seconds
}

/**
 * Asks GitHub, with a limit of 60 seconds. `options.seconds` comes first, then
 * GH_SECONDS.
 */
export function askGh(
  args: readonly string[],
  options: RunOptions = {},
): Promise<RunResult> {
  const seconds = options.seconds ?? secondsFrom('GH_SECONDS', 60)
  return run(['gh', ...args], { ...options, seconds })
}

/**
 * Runs git with a limit of 120 seconds, for a fetch or a merge commit, which
 * can also wait for a signature. `options.seconds` comes first, then
 * GIT_SECONDS.
 */
export function gitInTime(
  args: readonly string[],
  options: RunOptions = {},
): Promise<RunResult> {
  const seconds = options.seconds ?? secondsFrom('GIT_SECONDS', 120)
  return run(['git', ...args], { ...options, seconds })
}

/** Runs git with no limit of time, for work in the local repository. */
export function git(
  args: readonly string[],
  options: RunOptions = {},
): Promise<RunResult> {
  return run(['git', ...args], options)
}
