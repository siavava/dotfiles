/**
 * Reads and writes the files of `agents.ts` and `make-run.ts`. An error is an
 * `OsError`, so the command ends with its text and exit code 2.
 */
import {
  appendFileSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readSync,
  statSync,
  writeFileSync,
} from 'node:fs'

import { osErrorText } from '@skills/common/files'
import { readValue, type Value } from '@skills/common/json'
import { splitLines } from '@skills/common/text'

import { Expected, writable } from './text.ts'

/** An error of the operating system, or a folder that must exist. */
export class OsError extends Expected {}

/** The bytes of one read. A transcript can be large. */
const CHUNK = 8192

/** Does one operation on a path, and makes its error an `OsError`. */
function onPath<T>(path: string, work: () => T): T {
  try {
    return work()
  } catch (error) {
    throw new OsError(osErrorText(error, path))
  }
}

/** Joins two paths. An absolute second one stands alone. */
export function joinPath(folder: string, name: string): string {
  if (name.startsWith('/') || folder === '') {
    return name
  }

  return folder.endsWith('/') ? folder + name : `${folder}/${name}`
}

/** Tells if a path is a folder. A path that nobody can read is none. */
export function canSeeFolder(path: string): boolean {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

/** Returns the time of the last change in seconds. */
export function changeTime(path: string): number {
  const nanos = onPath(path, () => statSync(path, { bigint: true }).mtimeNs)
  return Number(nanos / 1_000_000_000n) + 1e-9 * Number(nanos % 1_000_000_000n)
}

/**
 * Returns the paths in a folder that a test accepts, in the order of the
 * folder and without hidden ones. A folder that nobody can read has none.
 */
export function pathsIn(
  folder: string,
  accepts: (name: string) => boolean,
): string[] {
  try {
    return readdirSync(folder)
      .filter(name => !name.startsWith('.') && accepts(name))
      .map(name => joinPath(folder, name))
  } catch {
    return []
  }
}

/**
 * Yields the text of a file in parts, with `\n` as the only line end. Bytes
 * that are not UTF-8 throw for `'strict'` and become U+FFFD for `'replace'`.
 */
function* partsOf(path: string, wrong: 'strict' | 'replace'): Generator<string> {
  const file = onPath(path, () => openSync(path, 'r'))
  const decoder = new TextDecoder('utf-8', {
    fatal: wrong === 'strict',
    ignoreBOM: true,
  })
  const bytes = Buffer.alloc(CHUNK)
  let held = ''

  try {
    while (true) {
      const count = onPath(path, () => readSync(file, bytes, 0, CHUNK, null))
      const text = held + decoded(decoder, bytes.subarray(0, count), count > 0)

      // The line feed of a pair can be in the next part.
      held = count > 0 && text.endsWith('\r') ? '\r' : ''
      yield text.slice(0, text.length - held.length).replace(/\r\n?/g, '\n')

      if (count === 0) {
        return
      }
    }
  } finally {
    closeSync(file)
  }
}

function decoded(decoder: TextDecoder, bytes: Uint8Array, stream: boolean): string {
  try {
    return decoder.decode(bytes, { stream })
  } catch {
    throw new TypeError("'utf-8' codec can't decode the file")
  }
}

/**
 * Yields the lines of a transcript without their ends. It reads no more of the
 * file than the caller takes. An agent can stop in the middle of a character.
 */
export function* linesOfFile(path: string): Generator<string> {
  let rest = ''

  for (const part of partsOf(path, 'replace')) {
    const lines = part.split('\n')
    lines[0] = rest + lines[0]
    rest = lines.pop()!
    yield* lines
  }

  if (rest !== '') {
    yield rest
  }
}

/** Yields the events of a transcript, without a last line cut in two. */
export function* events(path: string): Generator<Value> {
  for (const line of linesOfFile(path)) {
    let event: Value

    try {
      event = readValue(line)
    } catch (error) {
      if (error instanceof SyntaxError) {
        continue
      }

      throw error
    }

    yield event
  }
}

/** Returns the lines of a record file, without a repeated line. */
export function recordsOf(path: string): string[] {
  if (!existsSync(path)) {
    return []
  }

  return [...new Set(splitLines([...partsOf(path, 'strict')].join('')))]
}

/** Replaces a file. */
export function writeText(path: string, text: string): void {
  onPath(path, () => writeFileSync(path, ''))
  writeFileSync(path, writable(text))
}

/** Adds a text to a file, and makes the file when it does not exist. */
export function addText(path: string, text: string): void {
  onPath(path, () => appendFileSync(path, text))
}

/** Makes a folder and the folders above it. */
export function makeFolders(path: string): void {
  onPath(path, () => mkdirSync(path, { recursive: true }))
}
