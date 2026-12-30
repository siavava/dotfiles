/** Numbers that a person gives, read as shell arithmetic reads them. */
import { Stop } from './stop.ts'

/**
 * Returns the value of a number in shell arithmetic, or null for a text that
 * is not a number. A number that starts with 0 is octal, as in a shell.
 */
export function shellInteger(text: string): number | null {
  const [, sign = '', digits = ''] = /^\s*([-+]?)(\d+)\s*$/.exec(text) ?? []
  const octal = digits.length > 1 && digits.startsWith('0')

  if (digits === '' || (octal && /[89]/.test(digits))) {
    return null
  }

  return Number.parseInt(digits, octal ? 8 : 10) * (sign === '-' ? -1 : 1)
}

/**
 * Returns a number, or stops with a text on stderr. The exit code is 0 for a
 * word, as for an empty variable in shell arithmetic, and 1 for other texts.
 */
export function requireInteger(text: string, what: string): number {
  const value = shellInteger(text)

  if (value === null) {
    const code = /^\s*[A-Za-z_]\w*\s*$/.test(text) ? 0 : 1
    throw new Stop(code, `${text}: not a number of ${what}`, 'stderr')
  }

  return value
}
