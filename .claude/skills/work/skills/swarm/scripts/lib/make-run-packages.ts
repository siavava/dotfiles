/** The packages of a new run and the checks before its start. */
import { existsSync } from 'node:fs'

import { joinPath, OsError } from './agents-files.ts'
import { savePrompt } from './agents-prompt.ts'
import { atWork, type AtWork } from './agents-runs.ts'
import { findRepo, type Config, type Repo } from './config.ts'
import type { Options } from './make-run-options.ts'
import { isGate, needsOf, required } from './plan-packages.ts'
import type { Plan } from './plan-state.ts'
import { fail } from './stop.ts'

/** The stages that continue the work of a stopped agent. */
const STAGES = ['build', 'review', 'close'] as const

/** All stages, the one near its end first, so that it frees a slot. */
const ORDER = ['close', 'review', 'build', 'fresh'] as const

type Stage = typeof ORDER[number]

/** A package in the run file. */
export interface RunPackage {
  id: string
  slug: string
  repo: string
  kind: string
  stage: Stage
  /** One reviewer, not two. */
  light: boolean
  /** The branch of the open package that this one stands on. */
  below: string
  push: boolean
  /** The path of the saved brief with the findings. */
  brief: string
}

/** What the checks read. */
export interface Sources {
  plan: Plan
  options: Pick<Options, 'stacked' | 'word' | 'noBrief'>
}

/** Returns a repository that must be in the configuration. */
export function repoOf(config: Config, name: string): Repo {
  const repo = findRepo(config, name)

  if (!repo) {
    throw new TypeError(`no repository ${name}`)
  }

  return repo
}

/** Returns the slug of the one open package that this one stands on. */
export function packageBelow(
  plan: Plan,
  name: string,
  waits: readonly string[],
): string {
  const [first] = waits

  if (first === undefined || waits.length > 1 || isGate(first)) {
    fail(
      `${name} is not stacked on one package. It waits `
      + `for ${waits.join(', ') || 'nothing'}`,
    )
  }

  const { packages } = plan

  if (required(packages, first, 'repo') !== required(packages, name, 'repo')) {
    fail(`${first} is in another repository than ${name}`)
  }

  return required(packages, first, 'slug')
}

/** Returns the agents in a worktree, or stops when they are not known. */
function agentsIn(config: Config, slug: string): AtWork {
  try {
    return atWork(config, slug)
  } catch (error) {
    if (error instanceof OsError) {
      fail(`the agents are not known: ${error.message}`)
    }

    throw error
  }
}

/** Stops when there is no worktree, or when an agent can be at work. */
function checkWorktree({ config, packages }: Plan, name: string): void {
  const slug = required(packages, name, 'slug')
  const repo = required(packages, name, 'repo')
  const folder = joinPath(joinPath(config.worktrees, slug), repo)

  if (!existsSync(joinPath(folder, '.git'))) {
    fail(`${name} has no worktree at ${folder}`)
  }

  const { sure, unsure } = agentsIn(config, slug)

  if (sure.length > 0 || unsure.length > 0) {
    fail(
      `${name}: an agent has this worktree: ${[...sure, ...unsure].join(', ')}. `
      + 'When it is dead, use agents.ts ended',
    )
  }
}

/** Stops when a package cannot start, and returns the slug below it. */
function checkWaits({ plan, options }: Sources, name: string): string {
  const { config, packages, state: { merged } } = plan
  const waits = needsOf(packages.get(name)).filter(need => !merged.has(need))
  const below = options.stacked ? packageBelow(plan, name, waits) : ''

  if (merged.has(name)) {
    fail(`${name} is merged as ${merged.get(name)}`)
  }

  if (waits.length > 0 && below === '') {
    fail(`${name} waits for ${waits.join(', ')}`)
  }

  if (!existsSync(joinPath(config.scopes, `${name}.txt`))) {
    fail(`${name} has no scope file`)
  }

  return below
}

/** Stops when a package does not have a stage. */
function checkStage({ packages, state }: Plan, name: string, stage: Stage): void {
  if (stage === 'fresh' && state.launched.has(name)) {
    fail(`${name} was launched: give the stage build, review or close`)
  }

  const isLate = stage === 'review' || stage === 'close'

  if (packages.get(name)?.kind === 'solo' && isLate) {
    fail(`${name} is solo, so it has only the stage build`)
  }
}

/** Returns the path of the brief with the findings, for the stage close. */
function briefFor({ plan, options }: Sources, name: string, stage: Stage): string {
  const brief = stage === 'close' ? savePrompt(plan.config, name, 'close') : ''

  if (!brief && stage === 'close' && !options.noBrief) {
    fail(
      `${name}: no brief with the findings. Use ${name}:review, or --no-brief`,
    )
  }

  return brief ?? ''
}

/** Returns the entry of one argument, or stops with the reason. */
export function readPackage(sources: Sources, argument: string): RunPackage {
  const { plan, options } = sources
  const { config, packages } = plan
  const [name = '', ...words] = argument.split(':')
  const known: readonly string[] = [...STAGES, 'light']

  if (!packages.has(name) || words.some(word => !known.includes(word))) {
    fail(`"${argument}" is not a package with valid options`)
  }

  const below = checkWaits(sources, name)
  checkWorktree(plan, name)

  const stage = words.find((word): word is Stage => word !== 'light') ?? 'fresh'
  checkStage(plan, name, stage)

  const brief = briefFor(sources, name, stage)
  const { kind = 'feature', light = false } = packages.get(name)!
  const repo = required(packages, name, 'repo')

  return {
    id: name,
    slug: required(packages, name, 'slug'),
    repo,
    kind,
    stage,
    light: words.includes('light') || light,
    below,
    push: repoOf(config, repo).push === 'yes' || options.word !== '',
    brief,
  }
}

/** Reads all packages, or stops when one is in the list two times. */
export function readRunPackages(
  sources: Sources,
  names: readonly string[],
): RunPackage[] {
  const packages = names.map(name => readPackage(sources, name))

  if (new Set(packages.map(item => item.id)).size !== packages.length) {
    fail('a package is in the list two times')
  }

  return packages
}

/** Returns the packages with those near their end first. */
export function inOrder(packages: readonly RunPackage[]): RunPackage[] {
  return packages.toSorted(
    (one, two) => ORDER.indexOf(one.stage) - ORDER.indexOf(two.stage),
  )
}
