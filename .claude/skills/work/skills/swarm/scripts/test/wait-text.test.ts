/** The words that ask to wait, with the default `hold_re`. */
import { describe, expect, test } from 'bun:test'

import { DEFAULTS } from '../lib/config.ts'
import { patternOf } from '../lib/pattern.ts'
import { waitFirst, waitLower } from '../lib/wait-text.ts'

const hold = patternOf(DEFAULTS, 'hold_re')

test.each([
  ['do not merge', true],
  ['**Do not** `merge`', true],
  ['Don\u2019t yet be merged', true],
  ['must not be merged', true],
  ['cannot yet merge', true],
  ['not to merge', true],
  ['not ready to be merged', true],
  ['merge after #12', true],
  ['MERGE IT ONLY WITH the api', true],
  ['This must wait', true],
  ['it has to wait.', true],
  ['waits for #3', true],
  ['It wait until noon', true],
  ['Please hold off', true],
  ['blocked by #9', true],
  ['do not merger', false],
  ['do not mergeé', false],
  ['merge afterwards', false],
  ['to await', false],
  ['éwaits for it', false],
  ['household the', false],
  ['holds the lock', false],
  ['unblocked by', false],
])('%j asks to wait: %p', (text, asks) => {
  const shown = text.replace(/[*`]/g, '').replace('\u2019', "'")
  expect(waitFirst(text, hold)).toBe(asks ? shown : '')
  expect(waitLower(`Fine.\n\n- one\n- ${text}\n`, hold)).toBe(asks ? `- ${shown}` : '')
})

describe('the first paragraph and the lower text', () => {
  /** A body, the match in its first paragraph, and the match below that. */
  const bodies: [string, string | null, string, string][] = [
    ['no body', null, '', ''],
    ['only empty lines', '\n\n\n', '', ''],
    ['a heading is no paragraph', '## Title\n\nDo not merge\nthis.\n\nLower.',
      'Do not merge this.', ''],
    ['a heading with a text below it is one', '## Title\nHold this.\n\nMore.',
      '## Title Hold this.', ''],
    ['each has its first match', '# \n\n   \n\n#no\n\nblocked\nby x\n\nblocked by y\nwaits for z',
      'blocked by x', 'blocked by y'],
    ['Windows line ends', 'First\r\n\r\nSecond waits for\r\nblocked by it\r\n',
      '', 'Second waits for'],
    ['a line with spaces does not end a paragraph', 'a\n   \nhold it\n',
      'a     hold it ', ''],
  ]

  test.each(bodies)('%s', (_, body, first, lower) => {
    expect(waitFirst(body, hold)).toBe(first)
    expect(waitLower(body, hold)).toBe(lower)
  })

  test('a long text shows 160 characters', () => {
    expect(waitFirst(`${'😀'.repeat(200)} hold this`, hold)).toBe('😀'.repeat(160))
  })
})
