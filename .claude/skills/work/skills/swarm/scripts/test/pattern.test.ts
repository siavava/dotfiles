import { expect, test } from 'bun:test'

import { DEFAULTS } from '../lib/config.ts'
import { matchAround, patternOf, toRegExp, type PatternField } from '../lib/pattern.ts'
import { Stop } from '../lib/stop.ts'

test.each([
  ['\\bmerge\\b', 'mergeé', false],
  ['\\bmerge\\b', 'a merge.', true],
  ['a\\Bb', 'ab', true],
  ['a.b', 'a\u2028b', true],
  ['a.b', 'a\nb', false],
  ['(?s)a.b', 'a\nb', true],
  ['(?i)HOLD', 'hold', true],
  ['^b', 'a\nb', false],
  ['a$', 'a\n', true],
  ['a$', 'a\nb', false],
  ['\\Aa\\Z', 'a', true],
  ['a\\z', 'a\n', false],
  ['(?P<x>a)(?P=x)', 'aa', true],
  ['(?#note)ab', 'ab', true],
  ['[[:space:]]x[^[:alpha:]]', ' x1', true],
  ['[^[:alpha:]]x', 'ax', false],
  ['[]a]+$', ']a', true],
  ['[^]a]', ']', false],
  ['[\\w-]+$', 'é-', true],
  ["it\\'s\\ \\#1\\-2\\_", "it's #1-2_", true],
  ['a{ b} c]', 'a{ b} c]', true],
  ['ba{2}$', 'baa', true],
  ['\\d', '\u0663', true],
  ['\\.', 'x', false],
])('%s on %j is %p', (pattern, text, matches) => {
  expect(toRegExp(pattern).test(text)).toBe(matches)
})

test.each(['(a', 'a++', '(?>a)', '(?x)a b', 'a(?P>x)', '\\<a', '[[:nope:]]'])(
  'a script stops for %s',
  pattern => {
    let stop: unknown

    try {
      patternOf({ ...DEFAULTS, hold_re: pattern }, 'hold_re')
    } catch (error) {
      stop = error
    }

    expect(stop).toBeInstanceOf(Stop)
    expect((stop as Stop).code).toBe(2)
    expect((stop as Stop).text).toStartWith('config: "hold_re" is not a valid pattern')
  },
)

test('only title_re keeps the case', () => {
  expect(patternOf(DEFAULTS, 'title_re').flags).toBe('u')
  expect(patternOf(DEFAULTS, 'attribution_re').flags).toBe('iu')
})

test('matchAround gives the text on both sides', () => {
  const pattern = patternOf(DEFAULTS, 'narration_re')
  expect(matchAround(pattern, 'one\nas the Owner asked us\n', 3)).toBe('he Owner asked us')
  expect(matchAround(pattern, 'one', 3)).toBe('')
})

/** A field, a line, and the text that its default pattern finds. */
const DEFAULT_LINES: [PatternField, string, string][] = [
  ['title_re', '(feat): add the list', '(feat): a'],
  ['title_re', '(fix): 2 things', '(fix): 2'],
  ['title_re', '(Feat): add', ''],
  ['title_re', '(feat): Add', ''],
  ['title_re', 'feat: add', ''],
  ['title_re', '(feat) add', ''],
  ['attribution_re', 'Co-Authored-By: Claude <x>', 'Co-Authored-By: Claude'],
  ['attribution_re', 'Generated with a tool', 'Generated with'],
  ['attribution_re', 'noreply@anthropic.com', 'noreply@anthropic'],
  ['attribution_re', 'Claude Code', ''],
  ['narration_re', 'The owner asked for it', 'owner asked'],
  ['narration_re', 'the user  wanted', ''],
  ['narration_re', 'Approved by the lead', 'Approved by'],
  ['narration_re', 'a follow-up from #2', 'follow-up from'],
  ['narration_re', 'per the brief, and so on', 'per the brief'],
  ['narration_re', 'a long start of the line it was turned it down', 'turned it down'],
]

test.each(DEFAULT_LINES)('the default %s on %j finds %j', (field, line, found) => {
  expect(matchAround(patternOf(DEFAULTS, field), line, 0)).toBe(found)
})
