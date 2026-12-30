/** The texts of the errors of the operating system. */
import { constants } from 'node:os'

/** The errors whose text in bun is not that of the system. */
const TEXTS: Record<string, string> = {
  EACCES: 'Permission denied',
  EEXIST: 'File exists',
  EISDIR: 'Is a directory',
  ENOENT: 'No such file or directory',
  ENOTDIR: 'Not a directory',
  EPERM: 'Operation not permitted',
  EROFS: 'Read-only file system',
}

/** Returns the name of a system error, such as ENOENT, or an empty text. */
export function errorName(error: unknown): string {
  return error instanceof Error && 'code' in error ? String(error.code) : ''
}

/** Returns the number of a system error, or 1 for an error without one. */
export function errorNumber(error: unknown): number {
  const numbers: Record<string, number> = constants.errno
  return numbers[errorName(error)] ?? 1
}

/** Returns the reason of a system error, such as `Permission denied`. */
export function reasonOf(error: unknown): string {
  const known = TEXTS[errorName(error)]

  if (known !== undefined) {
    return known
  }

  const message = error instanceof Error ? error.message : String(error)
  const [, reason = message] = /^[A-Z0-9]+: ([^,]+)/.exec(message) ?? []
  return reason.charAt(0).toUpperCase() + reason.slice(1)
}

/** Returns a path in quotes. It does not escape a control character. */
function quoted(path: string): string {
  const mark = path.includes("'") && !path.includes('"') ? '"' : "'"
  const inner = path.replaceAll('\\', '\\\\')
  return mark + (mark === "'" ? inner.replaceAll("'", "\\'") : inner) + mark
}

/** Returns the text of a system error, with its number and the path. */
export function osErrorText(error: unknown, path: string): string {
  return errorName(error) in TEXTS
    ? `[Errno ${errorNumber(error)}] ${reasonOf(error)}: ${quoted(path)}`
    : (error as Error).message
}
