/** The build slots and the text of a run file. */
import { dirname, join, resolve } from 'node:path'

import { heldSlots } from './agents-runs.ts'
import type { Config, Repo } from './config.ts'
import { repoOf, type RunPackage } from './make-run-packages.ts'
import { terminal, type Output } from './output.ts'
import type { Plan } from './plan-state.ts'
import { fail } from './stop.ts'

const SCRIPTS = dirname(import.meta.dir)

/** The workflow script that a run file starts from. */
export const TEMPLATE = join(SCRIPTS, 'run-template.js')

const BLOCK = /(\/\/ CONFIG:BEGIN\n)[\s\S]*?(\/\/ CONFIG:END)/g

/** Returns the build slots of this run, from those that are free. */
export function chooseSlots(
  { config, state }: Plan,
  packages: readonly RunPackage[],
  wanted: number,
  output: Output = terminal,
): number {
  const heavy = packages.filter(item => repoOf(config, item.repo).heavy)

  if (heavy.length === 0) {
    return 0
  }

  const held = [...heldSlots(config, state.slots ?? new Map())]
  const text = held.map(([run, count]) => `${run} ${count}`).join(', ') || 'none'
  const used = held.reduce((sum, [, count]) => sum + count, 0)
  const free = config.heavy_slots - used
  const slots = wanted || Math.min(heavy.length, free)
  output.say(`slots: ${config.heavy_slots} in all, held: ${text}`)

  if (slots < 1 || slots > free) {
    fail(`${Math.max(free, 0)} slots are free`)
  }

  return slots
}

/** Returns the fields of a repository that the run file holds. */
function repoBlock(repo: Repo): object {
  return {
    gh: repo.gh,
    base: repo.base,
    wait: repo.ci_wait_minutes,
    heavy: repo.heavy,
    noCi: repo.no_ci,
    prepare: repo.prepare,
    gates: repo.gates,
    clean: repo.clean,
  }
}

/** Returns the facts that the run file holds. */
export function blockOf(
  config: Config,
  packages: readonly RunPackage[],
  slots: number,
  configFile: string,
): object {
  const used = new Set(packages.map(item => item.repo))
  const repos = Object.entries(config.repos)
    .filter(([name]) => used.has(name))
    .map(([name, repo]) => [name, repoBlock(repo)])

  return {
    project: config.project,
    worktrees: config.worktrees,
    scratch: config.scratch,
    messages: `${config.state}/msgs`,
    scopes: config.scopes,
    operatorSkill: config.operator_skill,
    tools: SCRIPTS,
    configFile: resolve(configFile),
    context: config.context,
    standard: config.standard,
    machine: config.machine,
    never: config.never,
    attribution: config.attribution_re,
    diskPath: config.disk_path,
    minFreeGib: config.min_free_gib,
    maxColumns: config.max_columns,
    titleForm: config.title_form,
    titleMax: config.title_max,
    generatedCommit: config.generated_commit,
    heavySlots: slots,
    model: config.model,
    repos: Object.fromEntries(repos),
    packages,
  }
}

/** Puts the facts into the template, or stops when it has no place for them. */
export function fillTemplate(template: string, block: object): string {
  const text = JSON.stringify(block, null, 2)

  if ([...template.matchAll(BLOCK)].length !== 1) {
    fail('the template has no CONFIG block')
  }

  return template.replace(
    BLOCK,
    (_, begin: string, end: string) => `${begin}const CONFIG = ${text}\n${end}`,
  )
}
