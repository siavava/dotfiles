/**
 * Numbers that a person gives, as an argument or in a variable. A number has
 * only digits: `010` is ten, and a sign, a space or an expression is refused.
 */
import { fail, WrongInput } from '../output/index.ts'

/** Returns a whole number of 0 or more, or null for another text. */
export function plainWhole(text: string): number | null {
  const number = /^\d+$/.test(text) ? Number(text) : Number.NaN
  return Number.isSafeInteger(number) ? number : null
}

/** Returns the whole number of an argument, or stops. */
export function wholeNumber(text: string, name: string): number {
  const number = plainWhole(text)

  if (number === null) {
    throw new WrongInput(`${name} is not a whole number: ${text}`)
  }

  return number
}

/** Returns the whole number in a variable, or its default, or stops. */
export function wholeFrom(variable: string, normal: number): number {
  const text = process.env[variable] || String(normal)
  return plainWhole(text) ?? fail(`${variable} is not a whole number: ${text}`)
}

/**
 * Returns the seconds in a variable, or its default, or stops. The number can
 * have a fraction, such as `0.5`.
 */
export function secondsFrom(variable: string, normal: number): number {
  const text = process.env[variable] || String(normal)

  if (!/^\d+(\.\d+)?$/.test(text)) {
    fail(`${variable} is not a number of seconds: ${text}`)
  }

  return Number(text)
}

/** Stops with exit code 2 when a text is not the number of a pull request. */
export function checkPullNumber(text: string): void {
  if (!/^[1-9][0-9]*$/.test(text)) {
    const reason = `'${text}' is not the number of a pull request`
    throw new WrongInput(`STOP: ${reason}`, 'stdout')
  }
}
