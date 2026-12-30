/** Parts and lengths of a text, in full characters. */

/** Returns the length of a text in Unicode characters, in each locale. */
export function lengthOf(text: string): number {
  return [...text].length
}

/** Returns the first characters. A pair of UTF-16 units is one character. */
export function firstPart(text: string, count: number): string {
  return [...text.slice(0, 2 * count)].slice(0, count).join('')
}

/** Returns the last characters. A pair of UTF-16 units is one character. */
export function lastPart(text: string, count: number): string {
  return [...text.slice(-2 * count)].slice(-count).join('')
}

/** Adds spaces after a text up to a width. */
export function padded(text: string, width: number): string {
  return text + ' '.repeat(Math.max(0, width - lengthOf(text)))
}

/** Puts one mark after each text. */
export function eachWith(texts: readonly string[], mark: string): string {
  return texts.map(text => text + mark).join('')
}
