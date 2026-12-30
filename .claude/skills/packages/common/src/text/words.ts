/** The words and the fields of a text. */

/** The white space of all scripts, as the inner text of a class. */
const SPACE = '\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a'
  + '\\u2028\\u2029\\u202f\\u205f\\u3000'

/** One character that is not white space, as text of an expression. */
export const NOT_SPACE = `[^${SPACE}]`

const SPACES = new RegExp(`[${SPACE}]+`)
const END_SPACES = new RegExp(`^[${SPACE}]+|[${SPACE}]+$`, 'g')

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
