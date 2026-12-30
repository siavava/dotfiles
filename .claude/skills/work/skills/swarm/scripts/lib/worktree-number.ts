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
 * Returns a number that is 0 or more. Another text stops the script with exit
 * code 1 and a line on stderr.
 */
export function requireInteger(text: string, what: string): number {
  const value = shellInteger(text)

  if (value === null || value < 0) {
    throw new Stop(1, `${text}: not a number of ${what}`, 'stderr')
  }

  return value
}

/** Stops with exit code 2 when a text is not the number of a pull request. */
export function checkPullNumber(text: string): void {
  if (!/^[1-9][0-9]*$/.test(text)) {
    throw new Stop(2, `STOP: '${text}' is not the number of a pull request`)
  }
}
