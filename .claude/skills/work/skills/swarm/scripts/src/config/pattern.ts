/**
 * The patterns of the configuration: `hold_re`, `title_re`, `narration_re` and
 * `attribution_re`. Users write them for jq and `grep -E`. A JavaScript
 * expression reads some of the same signs in another way, so this file writes
 * a pattern again before it compiles it:
 *
 * - `\b`, `\w`, `\d`, `\s` and `[[:space:]]` know all letters, not only ASCII
 * - `.` is each character but a line feed
 * - `^` and `$` are the start and the end of the text. A line feed can follow
 *   the end
 * - `(?i)` and `(?s)` at the start, `(?P<name>…)`, `(?P=name)`, `(?#…)`, `\A`,
 *   `\z` and `\Z` have their Python form
 * - a sign that needs no backslash can have one, and `{`, `}` and `]` can be
 *   normal characters. `{,2}` is normal text, as in jq
 *
 * A pattern that JavaScript cannot do, such as `a++` or `(?>…)`, stops the
 * script. A merge check must not pass because its pattern is broken.
 */
import { fail } from '@skills/common/output'

const WORD = '\\p{Alphabetic}\\p{M}\\p{Nd}\\p{Pc}'
const BEFORE = `(?<=[${WORD}])`
const NOT_BEFORE = `(?<![${WORD}])`
const AFTER = `(?=[${WORD}])`
const NOT_AFTER = `(?![${WORD}])`

/** The text of an escape outside of brackets. */
const ESCAPES: Record<string, string> = {
  b: `(?:${BEFORE}${NOT_AFTER}|${NOT_BEFORE}${AFTER})`,
  B: `(?:${BEFORE}${AFTER}|${NOT_BEFORE}${NOT_AFTER})`,
  w: `[${WORD}]`,
  W: `[^${WORD}]`,
  d: '\\p{Nd}',
  D: '\\P{Nd}',
  s: '\\p{White_Space}',
  S: '\\P{White_Space}',
  A: '(?<![\\s\\S])',
  z: '(?![\\s\\S])',
  Z: '(?=\\n?(?![\\s\\S]))',
}

/** The text of an escape in brackets. */
const CLASS_ESCAPES: Record<string, string> = {
  w: WORD,
  d: '\\p{Nd}',
  D: '\\P{Nd}',
  s: '\\p{White_Space}',
  S: '\\P{White_Space}',
}

/** The named classes of POSIX, as the inner text of a class. */
const NAMED_CLASSES: Record<string, string> = {
  alpha: '\\p{Alphabetic}',
  digit: '\\p{Nd}',
  alnum: '\\p{Alphabetic}\\p{Nd}',
  space: '\\p{White_Space}',
  blank: ' \\t',
  upper: '\\p{Lu}',
  lower: '\\p{Ll}',
  punct: '\\p{P}\\p{S}',
  xdigit: '0-9A-Fa-f',
}

/** Returns an escape: from the table, as it is, or without its backslash. */
function escapeText(pair: string, table: Record<string, string>): string {
  const mark = pair.slice(1)

  if (mark === '<' || mark === '>') {
    throw new SyntaxError(`use \\b in place of ${pair}`)
  }

  if (/[A-Za-z0-9]/.test(mark) || '^$\\.*+?()[]{}|/-'.includes(mark)) {
    // Outside of brackets a class sign needs no backslash, and "-" cannot.
    return table[mark] ?? (pair === '\\-' && table === ESCAPES ? '-' : pair)
  }

  return mark
}

/** Writes the inner text of a pair of brackets again. */
function classText(inner: string): string {
  return inner.replace(
    /\\([\s\S])|\[:(\w+):\]|[[\]]/gu,
    (part, escape?: string, name?: string) => {
      if (escape !== undefined) {
        return escapeText(part, CLASS_ESCAPES)
      }

      if (name === undefined) {
        return `\\${part}`
      }

      if (!Object.hasOwn(NAMED_CLASSES, name)) {
        throw new SyntaxError(`no character class ${part}`)
      }

      return NAMED_CLASSES[name]!
    },
  )
}

/** The parts of a pattern. All other characters stay as they are. */
const PARTS = new RegExp([
  '(?<escape>\\\\[\\s\\S])',
  '\\[(?<not>\\^?)(?<inner>\\]?(?:\\[:\\w+:\\]|\\\\[\\s\\S]|[^\\]\\\\])*)\\]',
  '(?<comment>\\(\\?#[^)]*\\))',
  '\\(\\?P<(?<group>\\w+)>',
  '\\(\\?P=(?<same>\\w+)\\)',
  '(?<count>\\{\\d+(?:,\\d*)?\\})',
  '(?<sign>[.$\\]{}])',
].join('|'), 'gu')

type Parts = Record<string, string | undefined>

function partText(whole: string, parts: Parts, dotAll: boolean): string {
  if (parts.escape !== undefined) {
    return escapeText(whole, ESCAPES)
  }

  if (parts.inner !== undefined) {
    return `[${parts.not}${classText(parts.inner)}]`
  }

  if (parts.comment !== undefined) {
    return ''
  }

  if (parts.group !== undefined) {
    return `(?<${parts.group}>`
  }

  if (parts.same !== undefined) {
    return `\\k<${parts.same}>`
  }

  if (whole === '.') {
    return dotAll ? '[\\s\\S]' : '[^\\n]'
  }

  if (whole === '$') {
    return ESCAPES.Z!
  }

  return parts.sign === undefined ? whole : `\\${whole}`
}

/**
 * Returns the expression for a pattern of the configuration. Throws a
 * `SyntaxError` for a pattern that JavaScript cannot do.
 */
export function toRegExp(
  pattern: string,
  options: { ignoreCase?: boolean } = {},
): RegExp {
  const start = /^\(\?([is]+)\)/.exec(pattern)
  const signs = start?.[1] ?? ''
  const source = pattern.slice(start?.[0].length ?? 0).replace(
    PARTS,
    (whole, ...rest) => partText(whole, rest.at(-1) as Parts, signs.includes('s')),
  )
  const ignoreCase = options.ignoreCase || signs.includes('i')

  return new RegExp(source, ignoreCase ? 'iu' : 'u')
}

/** The fields of the configuration that hold a pattern. */
const PATTERN_FIELDS = [
  'title_re',
  'hold_re',
  'narration_re',
  'attribution_re',
] as const

export type PatternField = typeof PATTERN_FIELDS[number]

type Patterns = Record<PatternField, string>

/** Returns the expression of a field, or the fault of its pattern. */
function compiled(config: Patterns, field: PatternField): RegExp | string {
  const pattern: unknown = config[field]

  if (typeof pattern !== 'string') {
    return `"${field}" is not a text`
  }

  try {
    return toRegExp(pattern, { ignoreCase: field !== 'title_re' })
  } catch (error) {
    return `"${field}" is not a valid pattern: ${(error as Error).message}`
  }
}

/** Returns the fault of each pattern that is not valid. */
export function patternFaults(config: Patterns): string[] {
  return PATTERN_FIELDS
    .map(field => compiled(config, field))
    .filter(result => typeof result === 'string')
}

/**
 * Returns the expression of a field. All fields but `title_re` ignore case.
 * Stops with exit code 2 when the pattern is not valid.
 */
export function patternOf(
  config: Patterns,
  field: PatternField,
): RegExp {
  const result = compiled(config, field)
  return typeof result === 'string' ? fail(result) : result
}

/**
 * Returns the first line of a text in which the expression has a match, or
 * undefined. A match cannot go over the end of a line.
 */
export function firstLineWith(pattern: RegExp, text: string): string | undefined {
  return text.replace(/\n$/, '').split('\n').find(line => pattern.test(line))
}

/**
 * Returns the first match with up to `width` characters on each side, or an
 * empty text. The match is in the first line that has one.
 */
export function matchAround(pattern: RegExp, text: string, width: number): string {
  const line = firstLineWith(pattern, text)
  const side = `[^\\n]{0,${width}}`
  const wide = new RegExp(`${side}(?:${pattern.source})${side}`, pattern.flags)

  return line === undefined ? '' : wide.exec(line)?.[0] ?? ''
}
