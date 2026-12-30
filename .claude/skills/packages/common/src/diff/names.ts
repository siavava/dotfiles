/** The file names that git prints. */

const ESCAPED: Record<string, number> = {
  a: 7,
  b: 8,
  t: 9,
  n: 10,
  v: 11,
  f: 12,
  r: 13,
}

/**
 * Returns the plain form of a file name that git puts in quotes, such as
 * `"caf\303\251.md"`. The name and the result have one character for each byte.
 * Git quotes a name with a quote mark, a backslash or a control character, and
 * without `core.quotePath=false` also a name that is not ASCII.
 */
export function unquoteName(name: string): string {
  if (!/^".*"$/s.test(name) || name.length < 2) {
    return name
  }

  return name.slice(1, -1).replace(
    /\\([0-7]{3}|.)/gs,
    (_, code: string) => {
      const byte = code.length === 3 ? Number.parseInt(code, 8) : ESCAPED[code]
      return byte === undefined ? code : String.fromCharCode(byte)
    },
  )
}
