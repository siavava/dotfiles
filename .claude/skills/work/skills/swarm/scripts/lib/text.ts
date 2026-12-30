/** Lines, words, parts and the order of texts. */

/** The white space of all scripts, as the inner text of a class. */
const SPACE = '\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a'
  + '\\u2028\\u2029\\u202f\\u205f\\u3000'

/** One character that is not white space, as text of an expression. */
export const NOT_SPACE = `[^${SPACE}]`

const SPACES = new RegExp(`[${SPACE}]+`)
const END_SPACES = new RegExp(`^[${SPACE}]+|[${SPACE}]+$`, 'g')
const LINE_ENDS = /\r\n|[\n-\r\x1c-\x1e\x85\u2028\u2029]/

/** Returns the words of a text, divided at the white space of all scripts. */
export function splitWords(text: string): string[] {
  return text.split(SPACES).filter(Boolean)
}

/** Returns the words of a text, divided only at spaces, tabs and line feeds. */
export function shellWords(text: string): string[] {
  return text.split(/[ \t\n]+/).filter(Boolean)
}

/** Returns a text without the white space at its ends. */
export function strip(text: string): string {
  return text.replace(END_SPACES, '')
}

function withoutLastEmpty(lines: string[]): string[] {
  return lines.at(-1) === '' ? lines.slice(0, -1) : lines
}

/** Returns the lines of a text. A line feed is the only line end. */
export function linesOf(text: string): string[] {
  return withoutLastEmpty(text.split('\n'))
}

/** Returns the lines of a text, divided at the line ends of all scripts. */
export function splitLines(text: string): string[] {
  return withoutLastEmpty(text.split(LINE_ENDS))
}

/** Returns the first line of a text. */
export function firstLine(text: string): string {
  return text.split('\n', 1)[0] ?? ''
}

/** Returns the last lines of a text with their line ends. */
export function tailLines(text: string, count: number): string {
  return (text.match(/[^\n]*\n|[^\n]+$/g) ?? []).slice(-count).join('')
}

/**
 * Splits a row into a number of fields. The last field holds the rest of the
 * row. A field that the row does not have is an empty text.
 */
export function fieldsOf(row: string, count: number): string[] {
  const fields: string[] = []
  let rest = row.replace(/^[ \t]+|[ \t]+$/g, '')

  while (fields.length < count - 1) {
    const [field = ''] = rest.split(/[ \t]/, 1)
    fields.push(field)
    rest = rest.slice(field.length).replace(/^[ \t]+/, '')
  }

  return [...fields, rest]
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
  return text + ' '.repeat(Math.max(0, width - [...text].length))
}

/** Puts one mark after each text. */
export function eachWith(texts: readonly string[], mark: string): string {
  return texts.map(text => text + mark).join('')
}

/** Compares two texts by code points. `<` compares UTF-16 units. */
export function byCodePoint(one: string, two: string): number {
  const left = [...one]
  const right = [...two]
  const place = left.findIndex((mark, index) => mark !== right[index])

  if (place === -1) {
    return left.length - right.length
  }

  const other = right[place]
  return other === undefined ? 1 : left[place]!.codePointAt(0)! - other.codePointAt(0)!
}

/** Returns the different texts, sorted by code points. */
export function sortedSet(texts: readonly string[]): string[] {
  return [...new Set(texts)].sort(byCodePoint)
}

/** Tells if the environment asks for the order of a language. */
function hasLanguageOrder(): boolean {
  const { LC_ALL, LC_COLLATE, LANG } = process.env
  const locale = LC_ALL || LC_COLLATE || LANG || 'C'
  return !/^(C|POSIX)(\.|$)/.test(locale)
}

/** Returns the different texts in the order of the locale. */
export function sortUnique(texts: readonly string[]): string[] {
  return hasLanguageOrder()
    ? [...new Set(texts)].sort(new Intl.Collator('en').compare)
    : sortedSet(texts)
}
