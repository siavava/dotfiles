/** Questions about files that more than one script asks. */
import { readFileSync, statSync } from 'node:fs'

const ERRORS: Record<string, string> = {
  ENOENT: '[Errno 2] No such file or directory',
  EACCES: '[Errno 13] Permission denied',
  EPERM: '[Errno 1] Operation not permitted',
  ENOTDIR: '[Errno 20] Not a directory',
  EISDIR: '[Errno 21] Is a directory',
}

/** Returns a path in quotes. It does not escape a control character. */
function quoted(path: string): string {
  const mark = path.includes("'") && !path.includes('"') ? '"' : "'"
  const inner = path.replaceAll('\\', '\\\\')
  return mark + (mark === "'" ? inner.replaceAll("'", "\\'") : inner) + mark
}

/** Returns the text of a system error, with its number and the path. */
export function osErrorText(error: unknown, path: string): string {
  const { code = '', message } = error as NodeJS.ErrnoException
  const known = ERRORS[code]
  return known ? `${known}: ${quoted(path)}` : message
}

/** Returns the reason of a system error, such as `Permission denied`. */
export function reasonOf(error: unknown): string {
  const { code, message } = error as NodeJS.ErrnoException

  // bun has a text of its own for this error.
  if (code === 'EEXIST') {
    return 'File exists'
  }

  const [, reason = message] = /^[A-Z0-9]+: ([^,]+)/.exec(message) ?? []
  return reason.charAt(0).toUpperCase() + reason.slice(1)
}

/**
 * Tells if a path is a folder or a link to one. It throws for a path that this
 * user cannot read: no answer must not look like "no folder".
 */
export function isFolder(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false
}

/**
 * Reads a text file in UTF-8 and changes each line end to a line feed. It
 * keeps a byte order mark, and throws a `TypeError` for bytes that are not
 * UTF-8.
 */
export function readText(path: string): string {
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
    .decode(readFileSync(path))
    .replace(/\r\n?/g, '\n')
}
