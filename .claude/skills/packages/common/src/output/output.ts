/**
 * The places where a script writes its text. A function that prints takes an
 * `Output`, so a caller can keep the text of a parallel call apart.
 */
import { writeSync } from 'node:fs'

/** A place for the normal text and the error text of a function. */
export interface Output {
  /** Writes one line of normal text. */
  say(line: string): void
  /** Writes one line of error text. */
  warn(line: string): void
  /** Writes normal text with no line end added. */
  write(text: string): void
  /** Writes error text with no line end added. */
  writeError(text: string): void
}

/** An output that holds its text in memory. */
export interface HeldOutput extends Output {
  /** The normal text up to now. */
  text(): string
}

/** Exit code of a program that wrote to a closed pipe: 128 + SIGPIPE. */
const CLOSED_PIPE = 141

/** Milliseconds before the next try when a pipe is full. */
const PIPE_PAUSE = 2

/** Writes part of the bytes and returns the count, 0 when the pipe is full. */
function writeSome(fd: number, bytes: Uint8Array): number {
  try {
    return writeSync(fd, bytes)
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code

    if (code === 'EPIPE') {
      process.exit(CLOSED_PIPE)
    }

    if (code !== 'EAGAIN') {
      throw error
    }

    return 0
  }
}

/** Writes all the bytes before it returns, so an exit after it loses nothing. */
function writeAll(fd: number, bytes: Uint8Array): void {
  let rest = bytes

  while (rest.length > 0) {
    const count = writeSome(fd, rest)
    rest = rest.subarray(count)

    if (count === 0) {
      Bun.sleepSync(PIPE_PAUSE)
    }
  }
}

/** Makes an output from two functions that write a text. */
function outputOf(
  write: (text: string) => void,
  writeError: (text: string) => void,
): Output {
  return {
    say: line => write(`${line}\n`),
    warn: line => writeError(`${line}\n`),
    write,
    writeError,
  }
}

/** Writes bytes to stdout, for a text that is not UTF-8. */
export function writeBytes(bytes: Uint8Array): void {
  writeAll(1, bytes)
}

/** The stdout and the stderr of the process. */
export const terminal: Output = outputOf(
  text => writeAll(1, Buffer.from(text)),
  text => writeAll(2, Buffer.from(text)),
)

/**
 * Returns an output that holds the normal text. The error text goes to
 * `errors`, or into the same text for `'merged'` (`2>&1` in a shell).
 */
export function holdOutput(errors: Output | 'merged' = terminal): HeldOutput {
  let held = ''
  const write = (text: string): void => {
    held += text
  }
  const writeError = errors === 'merged' ? write : errors.writeError

  return { ...outputOf(write, writeError), text: () => held }
}
