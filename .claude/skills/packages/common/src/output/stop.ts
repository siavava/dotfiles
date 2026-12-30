/**
 * The end of a script. A function throws a `Stop`, and `runMain` or
 * `inSubshell` prints its text and gives its code. No library function calls
 * `process.exit`, so one parallel call can end without the others.
 */
import { terminal, type Output } from './output.ts'

/** Ends the script, or the part of it that runs in `inSubshell`. */
export class Stop extends Error {
  /** The exit code. */
  readonly code: number
  /** The line to print, or an empty text for none. */
  readonly text: string
  /** Where the line goes. */
  readonly stream: 'stdout' | 'stderr'

  constructor(
    code: number,
    text = '',
    stream: 'stdout' | 'stderr' = 'stdout',
  ) {
    super(text)
    this.name = 'Stop'
    this.code = code
    this.text = text
    this.stream = stream
  }
}

/**
 * The stop for a wrong argument or variable. Its exit code is 2. A script in
 * which 2 has another meaning catches it and gives its own code.
 */
export class WrongInput extends Stop {
  constructor(text = '', stream: 'stdout' | 'stderr' = 'stderr') {
    super(2, text, stream)
    this.name = 'WrongInput'
  }
}

/** Stops with exit code 2 and `config: <text>` on stderr. */
export function fail(text: string): never {
  throw new WrongInput(`config: ${text}`)
}

/** The work of a script or of a subshell. No number means exit code 0. */
export type Work = number | void | Promise<number | void>

/** Prints the text of a stop and returns its code. */
function endWith(stop: Stop, output: Output): number {
  if (stop.text !== '' && stop.stream === 'stdout') {
    output.say(stop.text)
  } else if (stop.text !== '') {
    output.warn(stop.text)
  }

  return stop.code
}

/**
 * Runs the work and returns its exit code. A `Stop` ends only this work. An
 * error that no code expects prints its stack and gives code 1.
 */
export async function inSubshell(
  work: () => Work,
  output: Output = terminal,
): Promise<number> {
  try {
    return (await work()) ?? 0
  } catch (error) {
    if (error instanceof Stop) {
      return endWith(error, output)
    }

    output.warn(error instanceof Error ? error.stack ?? error.message : String(error))
    return 1
  }
}

/** Runs an entry file and ends the process with its exit code. */
export async function runMain(main: () => Work): Promise<never> {
  process.exit(await inSubshell(main))
}
