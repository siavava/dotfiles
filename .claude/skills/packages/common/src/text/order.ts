/** The order of texts. */

const collator = new Intl.Collator('en')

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

/** Compares two texts in the order of the locale. */
export function byLocale(one: string, two: string): number {
  return hasLanguageOrder() ? collator.compare(one, two) : byCodePoint(one, two)
}

/** Returns the different texts in the order of the locale. */
export function sortUnique(texts: readonly string[]): string[] {
  return [...new Set(texts)].sort(byLocale)
}
