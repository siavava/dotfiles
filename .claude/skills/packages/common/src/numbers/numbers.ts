/**
 * Numbers that a person gives, as an argument or in a variable. A number has
 * only digits: `010` is ten, and a sign, a space or an expression is refused.
 */
import { fail, WrongInput } from '../output/index.ts'

/**
 * The most seconds that a timer can hold. It counts milliseconds in 31 bits,
 * and after a larger number it ends at once.
 */
const MAX_SECONDS = Math.floor((2 ** 31 - 1) / 1000)
const MAX_MINUTES = Math.floor(MAX_SECONDS / 60)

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

/**
 * Returns the seconds of a number of minutes, or stops. It also stops for a
 * time that no timer can hold.
 */
export function minutesToSeconds(text: string, name: string): number {
  const minutes = wholeNumber(text, name)

  if (minutes > MAX_MINUTES) {
    throw new WrongInput(`${name} is over ${MAX_MINUTES} minutes: ${text}`)
  }

  return minutes * 60
}

/** Returns the whole number in a variable, or its default, or stops. */
export function wholeFrom(variable: string, normal: number): number {
  const text = process.env[variable] || String(normal)
  return plainWhole(text) ?? fail(`${variable} is not a whole number: ${text}`)
}

/**
 * Returns the seconds in a variable, or its default, or stops. The number can
 * have a fraction, such as `0.5`. It also stops for a time that no timer can
 * hold.
 */
export function secondsFrom(variable: string, normal: number): number {
  const text = process.env[variable] || String(normal)

  if (!/^\d+(\.\d+)?$/.test(text)) {
    fail(`${variable} is not a number of seconds: ${text}`)
  }

  const seconds = Number(text)

  if (seconds > MAX_SECONDS) {
    fail(`${variable} is over ${MAX_SECONDS} seconds: ${text}`)
  }

  return seconds
}

/** Stops with exit code 2 when a text is not the number of a pull request. */
export function checkPullNumber(text: string): void {
  if (!/^[1-9][0-9]*$/.test(text)) {
    const reason = `'${text}' is not the number of a pull request`
    throw new WrongInput(`STOP: ${reason}`, 'stdout')
  }
}
