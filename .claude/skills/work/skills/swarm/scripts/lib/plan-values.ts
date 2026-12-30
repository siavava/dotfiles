/**
 * The rules for values and numbers that show in the output and in the files of
 * plan.ts. The files of a running swarm hold these forms, so they stay as they
 * are.
 */

/** The inner text of the class `\w`: letters and numbers of each script. */
export const WORD = '\\p{L}\\p{N}_'

/** Digits that the form `:g` shows. */
const GENERAL_DIGITS = 6

/** Tells if an expression has a match for the full text. */
export function fullMatch(source: string, text: string): boolean {
  return new RegExp(`^(?:${source})$`, 'u').test(text)
}

/** Returns a value as a text. A missing field shows as `None`. */
export function shown(value: unknown): string {
  if (value === undefined || value === null) {
    return 'None'
  }

  if (typeof value === 'boolean') {
    return value ? 'True' : 'False'
  }

  return String(value)
}

/** Tells if a value is empty, zero, false or not there. */
export function isEmpty(value: unknown): boolean {
  if (typeof value === 'object' && value !== null) {
    return Object.keys(value).length === 0
  }

  return !value
}

/** Joins texts. Throws for an item that is not a text. */
export function joinTexts(items: Iterable<unknown>, mark: string): string {
  return [...items].map(item => {
    if (typeof item !== 'string') {
      throw new TypeError(`${shown(item)} is not a text`)
    }

    return item
  }).join(mark)
}

/** Removes the zeros at the end of a fraction. */
function withoutEndZeros(number: string): string {
  return number.includes('.') ? number.replace(/\.?0+$/, '') : number
}

/** Returns a number in the form `:g`, with at most six digits. */
export function general(number: number): string {
  const [digits = '', power = ''] = number
    .toExponential(GENERAL_DIGITS - 1)
    .split('e')
  const exponent = Number(power)

  if (exponent >= -4 && exponent < GENERAL_DIGITS) {
    return withoutEndZeros(number.toFixed(GENERAL_DIGITS - 1 - exponent))
  }

  const size = String(Math.abs(exponent)).padStart(2, '0')
  return `${withoutEndZeros(digits)}e${exponent < 0 ? '-' : '+'}${size}`
}
