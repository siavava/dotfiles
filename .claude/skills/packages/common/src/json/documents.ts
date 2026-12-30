/** Texts that hold more than one JSON value. */

/** Returns the place after the JSON value that starts at a bracket. */
function endOfDocument(text: string, start: number): number {
  const marks = /"(?:[^"\\]|\\[\s\S])*"|[[\]{}]/g
  marks.lastIndex = start
  let depth = 0

  for (let found = marks.exec(text); found; found = marks.exec(text)) {
    const [mark] = found

    if (mark === '[' || mark === '{') {
      depth++
    } else if (mark === ']' || mark === '}') {
      depth--
    }

    if (depth === 0) {
      return marks.lastIndex
    }
  }

  return text.length
}

/**
 * Returns the objects and lists of a text that holds them one after the other.
 * `gh api --paginate` prints the pages of an object in this way. Throws a
 * `SyntaxError` for another text.
 */
export function jsonDocuments(text: string): unknown[] {
  const documents: unknown[] = []
  let rest = text.trim()

  while (rest !== '') {
    const end = endOfDocument(rest, 0)
    documents.push(JSON.parse(rest.slice(0, end)))
    rest = rest.slice(end).trimStart()
  }

  return documents
}
