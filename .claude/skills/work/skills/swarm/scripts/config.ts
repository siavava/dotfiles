#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * usage: config.ts check   check each field, path and pattern
 *
 * Reads the configuration file of a swarm, named by SWARM_CONFIG.
 * phases/setup.md explains each field.
 */
import { pathFaults, secretFaults } from './lib/config-check.ts'
import { loadConfig, type Config } from './lib/config.ts'
import { terminal } from './lib/output.ts'
import { patternFaults } from './lib/pattern.ts'
import { fail, runMain } from './lib/stop.ts'

/** Prints each fault and returns the exit code. */
function check(config: Config): number {
  const wrong = [
    ...pathFaults(config),
    ...patternFaults(config),
    ...secretFaults(config),
  ]
  const count = Object.keys(config.repos).length

  for (const line of [...wrong, `${count} repositories, ${wrong.length} faults`]) {
    terminal.say(line)
  }

  return wrong.length > 0 ? 1 : 0
}

function main(): number {
  if (process.argv[2] !== 'check') {
    fail('usage: config.ts check')
  }

  return check(loadConfig())
}

if (import.meta.main) {
  await runMain(main)
}
