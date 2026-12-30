import { afterAll, expect, test } from 'bun:test'

import { messageFaults, messageText, squashSubject } from '../../src/squash/index.ts'
import { makeFolder, putFile, removeFolder } from '../../src/testing/index.ts'

const root = makeFolder()
afterAll(() => removeFolder(root))

test('the text of a message has no empty line and no trailer of the tools', () => {
  expect(messageText('a\n\nCo-Authored-By: evilalt <x>\n')).toBe('a')
})

const LIST = 'the message is a list'
const LINES = 'the message is not one paragraph'

test.each<[string, string, string[]]>([
  ['nothing', '', []],
  ['600 characters that are not ASCII', '\u00e9'.repeat(600), []],
  ['601 characters', 'a'.repeat(601), ['the message has 601 characters']],
  ['a number after a line', 'a\n 1. b', [LINES, LIST]],
  ['a star after spaces', ' \t* a', [LIST]],
  ['a dash after a no-break space', '\u00a0- a', [LIST]],
  ['marks that make no list', '-a 1.b *c*', []],
  ['another trailer', 'a\nCo-authored-by: other <e>', [LINES]],
])('the shape of a message: %s', (_, text, faults) => {
  expect(messageFaults(text)).toEqual(faults)
})

test('a file replaces the title in the subject', () => {
  putFile(`${root}/subject`, '(feat): short\nmore')
  expect(squashSubject(`${root}/subject`, 'long', '5')).toBe('(feat): short (#5)')
  expect(squashSubject(`${root}/none`, 'long', '5')).toBe('long (#5)')
})
