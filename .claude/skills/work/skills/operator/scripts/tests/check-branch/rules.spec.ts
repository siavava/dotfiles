import { expect, test } from 'bun:test'

import {
  badSubjects,
  messageFault,
  processesOf,
  signatureFaults,
} from '#check-branch'

test('authored commits have a signature, and those of the bot do not', () => {
  const lines = ['a G Ann x', 'b N Ann x', 'c N evilalt x', 'd G evilalt x']
  expect(signatureFaults(lines)).toEqual({
    unsigned: ['b N Ann x'],
    signedBot: ['d G evilalt x'],
  })
})

test('a subject has a lowercase type and does not start with A to Z', () => {
  const good = ['ab1 (x): good', 'ab1 (x): 1 digit', 'ab1 (x): \u00c9cole']
  const bad = [
    'ab1 (x): Upper',
    'ab1 x: no brackets',
    'ab1 (X): upper type',
    'ab1 (x):no space',
    'ab1 (a-b): dash',
  ]
  expect(badSubjects([...good, ...bad])).toEqual(bad)
})

test('a message has no em-dash and no attribution, except of the bot', () => {
  expect(messageFault('GENERATED WITH x')).toStartWith('attribution')
  expect(messageFault('a \u2014 b')).toStartWith('em-dash')
  expect(messageFault('Co-authored-by: evilalt')).toBeUndefined()
})

test('a search for the worktree and this check are not its processes', () => {
  const lines = ['1 a /wt', '2 b /other', '3 grep /wt', '4 check-branch /wt']
  expect(processesOf('/wt', lines)).toEqual(['1 a /wt'])
})
