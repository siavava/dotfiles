#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * usage: play-template.ts <run file or template>
 *
 * Does each check of `run-template/player.ts` on one script. An error ends it.
 */
import { readFileSync } from 'node:fs'

import { CHECKS, Player } from '../run-template/player.ts'

const player = new Player(readFileSync(process.argv[2]!, 'utf8'))

for (const check of Object.values(CHECKS)) {
  await check(player)
}

console.log(`template: pass, ${Object.keys(CHECKS).length} checks`)
