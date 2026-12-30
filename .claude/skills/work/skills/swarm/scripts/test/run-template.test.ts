/** The stages of `run-template.js`. The scenario checks a written run file. */
import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'

import { SCRIPTS } from './helpers.ts'
import { CHECKS, Player } from './template-player.ts'

const template = readFileSync(`${SCRIPTS}/run-template.js`, 'utf8')
const player = new Player(template)

test.each(Object.entries(CHECKS))('%s', (_, check) => check(player))

test('an agent starts plan.ts from the folder of the scripts', () => {
  expect(template).toContain("'${CONFIG.tools}/plan.ts' open")
})
