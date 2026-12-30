/** The order of the work: the chains, what can start and what is in work. */
import { terminal, type Output } from './output.ts'
import {
  fieldFaults,
  findCycle,
  needsOf,
  onBranch,
  overlapFaults,
  ownsOf,
  required,
  type Package,
} from './plan-packages.ts'
import { leftOf, type Plan } from './plan-state.ts'
import { general, joinTexts, shown } from './plan-values.ts'
import { fail } from './stop.ts'
import { byCodePoint } from './text.ts'

/** A list of packages that wait for each other, and the sum of their hours. */
export interface Chain {
  hours: number
  names: string[]
}

/** The most open waits of a package that `next` shows as near. */
const NEAR = 2

/** Compares by hours, then by the ids. */
export function compareChains(one: Chain, two: Chain): number {
  if (one.hours !== two.hours) {
    return one.hours - two.hours
  }

  const place = one.names.findIndex((name, index) => name !== two.names[index])
  const [left, right] = [one.names[place], two.names[place]]

  return left === undefined || right === undefined
    ? one.names.length - two.names.length
    : byCodePoint(left, right)
}

/** Returns the longest chain, or an empty one. */
function longest(chains: Iterable<Chain>): Chain {
  let top: Chain | undefined

  for (const chain of chains) {
    if (!top || compareChains(chain, top) > 0) {
      top = chain
    }
  }

  return top ?? { hours: 0, names: [] }
}

/** Returns the hours of a package. */
function hoursOf(entry: Package): number {
  const hours: unknown = entry.hours === undefined ? 1 : entry.hours

  if (typeof hours !== 'number' && typeof hours !== 'boolean') {
    throw new TypeError(`"hours" is not a number: ${shown(hours)}`)
  }

  return Number(hours)
}

/** Returns, for each package, the open packages that wait for it. */
function followers({ packages, state }: Plan): Map<string, string[]> {
  const after = new Map<string, string[]>(
    [...packages.keys()].map(name => [name, []]),
  )

  for (const [name, entry] of packages) {
    for (const need of needsOf(entry)) {
      if (!state.merged.has(name)) {
        after.get(need)?.push(name)
      }
    }
  }

  return after
}

/** Returns, for each package that is left, its longest chain of work. */
export function chainsOf(plan: Plan): Map<string, Chain> {
  if (findCycle(plan.packages).length > 0) {
    fail('the packages have a circular wait: run plan.ts check')
  }

  const after = followers(plan)
  const known = new Map<string, Chain>()

  function chain(name: string): Chain {
    const ready = known.get(name)

    if (ready) {
      return ready
    }

    const tail = longest(after.get(name)!.map(chain))
    const made = {
      hours: hoursOf(plan.packages.get(name)!) + tail.hours,
      names: [name, ...tail.names],
    }

    known.set(name, made)
    return made
  }

  return new Map(leftOf(plan).map(name => [name, chain(name)]))
}

/** Prints each fault of the package file and returns the exit code. */
export function check(plan: Plan, output: Output = terminal): number {
  const { config, packages, state } = plan
  const faults = fieldFaults(config, packages)
  const cycle = findCycle(packages)

  if (cycle.length > 0) {
    faults.push(`circular wait: ${cycle.join(' -> ')}`)
  }

  faults.push(...overlapFaults(packages, state.merged))

  for (const line of faults) {
    output.say(line)
  }

  output.say(`${packages.size} packages, ${faults.length} faults`)
  return faults.length > 0 ? 1 : 0
}

/** Prints the longest chain that is left. */
export function showPath(plan: Plan, output: Output = terminal): void {
  const left = chainsOf(plan)

  if (left.size === 0) {
    output.say('each package is merged')
    return
  }

  const { hours, names } = longest(left.values())
  output.say(`${general(hours)} h: ${names.join(' -> ')}`)
}

/** Prints the packages that can start, and those that nearly can. */
export function showNext(plan: Plan, output: Output = terminal): void {
  const { packages, state } = plan
  const left = [...chainsOf(plan)].sort(([, one], [, two]) => two.hours - one.hours)

  for (const [name, { hours }] of left) {
    if (state.launched.has(name)) {
      continue
    }

    const entry = packages.get(name)!
    const waits = needsOf(entry).filter(need => !state.merged.has(need))
    const text = `${name} (${shown(entry.repo)}, chain ${general(hours)} h)`

    if (waits.length === 0) {
      output.say(`READY ${text}`)
    } else if (waits.length <= NEAR) {
      output.say(`near  ${text} waits for ${joinTexts(waits, ', ')}`)
    }
  }
}

/** Prints the packages in work now, with the files that they own. */
export function showOpen(
  { packages, state }: Plan,
  output: Output = terminal,
): void {
  const names = [...state.launched.keys()]
    .filter(name => packages.has(name) && !state.merged.has(name))

  for (const name of names) {
    const owns = joinTexts(ownsOf(packages.get(name)!), ', ')
    const branch = [
      shown(required(packages, name, 'repo')),
      shown(required(packages, name, 'slug')),
    ].join('/')
    output.say(`${branch} (${name}): ${owns}`)
  }

  if (names.length === 0) {
    output.say('no open package')
  }
}

/** Returns each wait of the packages of a branch that is still open. */
export function openWaits(plan: Plan, repo: string, slug: string): string[] {
  return onBranch(plan.packages, repo, slug)
    .flatMap(name => needsOf(plan.packages.get(name)))
    .filter(need => !plan.state.merged.has(need))
}
