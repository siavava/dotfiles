/** The package file of a swarm, and the faults that `plan.ts check` finds. */
import { existsSync } from 'node:fs'
import { posix } from 'node:path'

import type { Config } from './config.ts'
import { JsonError } from './json.ts'
import { readOrdered, type Json } from './ordered-json.ts'
import { fullMatch, isEmpty, shown, WORD } from './plan-values.ts'
import { fail } from './stop.ts'

/**
 * One package of the file. Nothing checks the fields before `plan.ts check`
 * runs, so each one can be absent.
 */
export interface Package {
  /** The name of the repository in the configuration. */
  repo?: string
  /** The branch, and the folder of the worktree. */
  slug?: string
  title?: string
  /** `solo` marks a package that delivers a report and no pull request. */
  kind?: string
  /** The size of the work. The default is 1. */
  hours?: number
  /** The ids of other packages, and gates (`USER:<question>`). */
  needs?: string[]
  /** The patterns of the files that the package can change. */
  owns?: string[]
  /** The package needs only one reviewer. */
  light?: boolean
}

/** The packages by id, in the order of the file. */
export type Packages = Map<string, Package>

/** A safe id or slug. */
const SAFE = `[A-Za-z0-9][${WORD}.-]*`

/** Changes the ordered form of one package to an object. */
function packageOf(name: string, value: Json): Package {
  if (!(value instanceof Map)) {
    throw new TypeError(`the package ${name} is not an object`)
  }

  return Object.fromEntries(value) as Package
}

/** Reads the packages. Stops with exit code 2 when the file has no JSON. */
export function readPackages(config: Pick<Config, 'packages'>): Packages {
  let read: Json

  try {
    read = readOrdered(config.packages)
  } catch (error) {
    if (error instanceof JsonError) {
      fail(`${config.packages}: ${error.message}`)
    }

    throw error
  }

  if (!(read instanceof Map)) {
    throw new TypeError(`${config.packages} does not hold an object`)
  }

  return new Map([...read].map(([name, value]) => [name, packageOf(name, value)]))
}

/** Tells if a wait is an answer of the user and not a package. */
export function isGate(need: string): boolean {
  return need.startsWith('USER:')
}

/** Returns the waits of a package. An unknown package has none. */
export function needsOf(entry: Package | undefined): string[] {
  return entry?.needs === undefined ? [] : [...entry.needs]
}

/** Returns the patterns of the files of a package. */
export function ownsOf(entry: Package): string[] {
  return entry.owns === undefined ? [] : [...entry.owns]
}

/** Returns a field that a command cannot do without, or throws. */
export function required(
  packages: Packages,
  name: string,
  field: 'repo' | 'slug',
): string {
  const value = packages.get(name)?.[field]

  if (value === undefined) {
    throw new Error(`${name} has no "${field}". Run plan.ts check`)
  }

  return value
}

/** Stops when an id is in no package, since a wrong id hides a wait. */
export function refuseUnknown(packages: Packages, names: string[]): void {
  const wrong = names.filter(name => !packages.has(name))

  if (wrong.length > 0 || names.length === 0) {
    fail(`not in the package file: ${wrong.join(', ') || '-'}`)
  }
}

/** Returns the ids of the packages with this branch. */
export function onBranch(packages: Packages, repo: string, slug: string): string[] {
  return [...packages]
    .filter(([, entry]) => entry.repo === repo && entry.slug === slug)
    .map(([name]) => name)
}

/** Returns the ids of one circular wait, or an empty list. */
export function findCycle(packages: Packages): string[] {
  const finished = new Set<string>()

  function visit(name: string, trail: string[]): string[] {
    if (trail.includes(name)) {
      return [...trail.slice(trail.indexOf(name)), name]
    }

    if (finished.has(name) || !packages.has(name)) {
      return []
    }

    for (const need of needsOf(packages.get(name))) {
      const cycle = visit(need, [...trail, name])

      if (cycle.length > 0) {
        return cycle
      }
    }

    finished.add(name)
    return []
  }

  for (const name of packages.keys()) {
    const cycle = visit(name, [])

    if (cycle.length > 0) {
      return cycle
    }
  }

  return []
}

/** Returns each package that must merge before this one. */
export function ancestors(packages: Packages, name: string): Set<string> {
  const found = new Set<string>()
  const queue = [name]

  while (queue.length > 0) {
    for (const need of needsOf(packages.get(queue.pop()!))) {
      if (!found.has(need)) {
        found.add(need)
        queue.push(need)
      }
    }
  }

  return found
}

/** Returns the part of a pattern before its first wildcard. */
export function fixedPart(pattern: string): string {
  return pattern.split(/[*?[{]/)[0]!
}

/** Returns the patterns of two packages that can name the same file. */
export function sharedPaths(one: Package, two: Package): string[] {
  const pairs: string[] = []

  for (const left of ownsOf(one)) {
    for (const right of ownsOf(two)) {
      const a = fixedPart(left)
      const b = fixedPart(right)

      if (a.startsWith(b) || b.startsWith(a)) {
        pairs.push(left === right ? left : `${left} ~ ${right}`)
      }
    }
  }

  return pairs
}

/** Returns the faults in the repository, the waits and the scope file. */
function placeFaults(
  config: Pick<Config, 'repos' | 'scopes'>,
  packages: Packages,
  name: string,
): string[] {
  const entry = packages.get(name)!
  const faults = (['repo', 'slug', 'owns'] as const)
    .filter(field => isEmpty(entry[field]))
    .map(field => `${name}: no "${field}"`)

  if (!Object.hasOwn(config.repos, shown(entry.repo))) {
    faults.push(`${name}: unknown repository ${shown(entry.repo)}`)
  }

  for (const need of needsOf(entry)) {
    if (!packages.has(need) && !isGate(need)) {
      faults.push(`${name}: waits for ${need}, which is not listed`)
    }
  }

  if (!existsSync(posix.resolve(config.scopes, `${name}.txt`))) {
    faults.push(`${name}: no scope file`)
  }

  return faults
}

/**
 * Returns the faults in the id and the slug. A colon and a space divide the
 * arguments and the ledger lines, so neither can hold one.
 */
function nameFaults(name: string, slug: string): string[] {
  const faults: string[] = []

  if (!fullMatch(SAFE, name)) {
    faults.push(`${name}: the id has a character that is not safe`)
  }

  if (slug.startsWith('join-') || !fullMatch(SAFE, slug)) {
    faults.push(`${name}: "${slug}" is not a slug of a package`)
  }

  return faults
}

/** Returns the faults that one package shows on its own. */
export function fieldFaults(
  config: Pick<Config, 'repos' | 'scopes'>,
  packages: Packages,
): string[] {
  const faults: string[] = []
  const slugs = new Map<string, string>()

  for (const [name, entry] of packages) {
    const slug = entry.slug || ''
    faults.push(...placeFaults(config, packages, name), ...nameFaults(name, slug))

    if (slugs.has(slug)) {
      faults.push(`${name}: has the slug of ${slugs.get(slug)}`)
    }

    slugs.set(slug, name)
  }

  return faults
}

/**
 * Returns the files that two packages own and can change at the same time. A
 * merged package and two packages that wait for each other are no fault.
 */
export function overlapFaults(
  packages: Packages,
  merged: ReadonlyMap<string, unknown>,
): string[] {
  const before = new Map(
    [...packages.keys()].map(name => [name, ancestors(packages, name)]),
  )
  const left = [...packages].filter(([name]) => !merged.has(name))
  const faults: string[] = []

  for (const [index, [one, first]] of left.entries()) {
    for (const [two, second] of left.slice(index + 1)) {
      const apart = (first.repo ?? null) !== (second.repo ?? null)

      if (apart || before.get(two)!.has(one) || before.get(one)!.has(two)) {
        continue
      }

      for (const pair of sharedPaths(first, second)) {
        faults.push(`${one} and ${two} can run together and own ${pair}`)
      }
    }
  }

  return faults
}
