#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * Write a workflow script for a list of packages from run-template.js.
 *
 * usage: make-run.ts [option ...] <out.js> <id>[:build|:review|:close][:light] ...
 *
 * A package must have each of its waits merged, and no agent may work in its
 * worktree. The stages continue the work of a stopped agent: "build" in the
 * middle of the scope, "review" when the build is done, and "close" when the
 * findings exist.
 *   --slots <n>       build slots of this run (default: those that are free)
 *   --stacked         the packages stand on the branch of the one open package
 *                     that they wait for. Their closers do not push
 *   --word "<text>"   the user's words that allow the push of these packages,
 *                     for a repository with "push": "ask"
 *   --no-brief        start "close" also when the brief with the findings is
 *                     lost. The closer then does both reviews itself
 */
import { readFileSync, writeFileSync } from 'node:fs'

import { loadConfig, type Config } from './lib/config.ts'
import { freeGib } from './lib/disk.ts'
import { logLine } from './lib/ledger.ts'
import {
  blockOf,
  chooseSlots,
  fillTemplate,
  TEMPLATE,
} from './lib/make-run-file.ts'
import {
  ArgumentFault,
  readOptions,
  type Options,
} from './lib/make-run-options.ts'
import {
  inOrder,
  readRunPackages,
  type RunPackage,
} from './lib/make-run-packages.ts'
import { terminal } from './lib/output.ts'
import { openPlan, requireState } from './lib/plan-state.ts'
import { fail, runMain, Stop } from './lib/stop.ts'
import { headerText } from './lib/usage.ts'

/** Returns the options, or stops with the usage and the fault. */
function optionsOrStop(): Options {
  try {
    return readOptions(process.argv.slice(2))
  } catch (error) {
    if (error instanceof ArgumentFault) {
      const text = `usage: ${headerText()}make-run.ts: error: ${error.message}`
      throw new Stop(2, text, 'stderr')
    }

    throw error
  }
}

/** Returns the free disk space, or stops when it is below the floor. */
function checkDisk(config: Config): number {
  const free = freeGib(config.disk_path)

  if (Number.isNaN(free)) {
    throw new Error(`the free space of ${config.disk_path} is not known`)
  }

  if (free < config.min_free_gib) {
    fail(`${free} GiB free, the floor is ${config.min_free_gib}`)
  }

  return free
}

/** Returns the ids of packages with a space between them. */
function idsOf(packages: readonly RunPackage[]): string {
  return packages.map(item => item.id).join(' ')
}

/** Writes the run file. */
function main(): number {
  const config = loadConfig()
  const plan = openPlan(config)
  const options = optionsOrStop()
  requireState(config)

  const free = checkDisk(config)
  const given = readRunPackages({ plan, options }, options.names)
  const packages = inOrder(given)
  const slots = chooseSlots(plan, packages, options.slots)
  const block = blockOf(config, packages, slots, process.env.SWARM_CONFIG!)
  const { target, word } = options
  writeFileSync(target, fillTemplate(readFileSync(TEMPLATE, 'utf8'), block))

  if (word && !logLine(config, `push allowed for ${idsOf(given)}. The user: "${word}"`)) {
    return 1
  }

  const kept = packages.filter(item => !item.push)
  terminal.say(`${target}: ${idsOf(packages)}, ${slots} slots, ${free} GiB free`)

  if (kept.length > 0) {
    terminal.say(`no push without the word of the user: ${idsOf(kept)}`)
  }

  terminal.say(`After the start: plan.ts launched <wf_ id> ${target}`)
  return 0
}

if (import.meta.main) {
  await runMain(main)
}
