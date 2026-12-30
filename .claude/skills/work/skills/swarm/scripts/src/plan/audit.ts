/** The search for deliveries that nobody recorded. */
import { fail, Stop, terminal, type Output } from '@skills/common/output'
import { ghList } from '@skills/common/process'
import { firstPart, sortedSet, strip } from '@skills/common/text'

import { askAgents } from '#agents'
import { findRepo } from '#config'

import { required } from './packages.ts'
import { ledgerLines, leftOf, type Plan } from './state.ts'
import { shown, WORD } from './values.ts'

/** The fields of a merged pull request that the audit reads. */
export interface MergedPull {
  number: number
  headRefName: string
  title: string
  body: string | null
}

/** Returns an expression that finds an id as a word of its own. */
function wordPattern(name: string): RegExp {
  const text = name.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')
  return new RegExp(`(?<![${WORD}-])${text}(?![${WORD}-])`, 'u')
}

/** Tells if a text holds the id as a word of its own. */
export function namesPackage(text: string, name: string): boolean {
  return wordPattern(name).test(text)
}

/** Returns the merged pull requests of a repository. */
function mergedPulls(gh: string): Promise<MergedPull[]> {
  return ghList([
    'pr',
    'list',
    '--repo',
    gh,
    '--state',
    'merged',
    '--limit',
    '200',
    '--json',
    'number,headRefName,title,body',
  ], { stderr: 'keep' })
}

/**
 * Asks for the merged pull requests of all repositories at the same time. Stops
 * with one line that names each repository that gave no answer.
 */
async function pullsByRepo(
  { config }: Plan,
  repos: string[],
): Promise<Map<string, MergedPull[]>> {
  const answers = await Promise.allSettled(repos.map(async repo => {
    const entry = findRepo(config, repo)

    if (!entry) {
      throw new Error('not in the configuration')
    }

    return mergedPulls(entry.gh)
  }))
  const pulls = new Map<string, MergedPull[]>()
  const faults: string[] = []

  for (const [index, answer] of answers.entries()) {
    const repo = repos[index]!

    if (answer.status === 'fulfilled') {
      pulls.set(repo, answer.value)
    } else {
      faults.push(`${shown(repo)} (${(answer.reason as Error).message})`)
    }
  }

  if (faults.length > 0) {
    fail(`no list of merged pull requests for ${faults.join(', ')}`)
  }

  return pulls
}

/** Returns the packages that a merged pull request delivers or names. */
function pullSigns(
  { packages }: Plan,
  left: string[],
  repo: string,
  pull: MergedPull,
): string[] {
  const text = `${shown(pull.title)}\n${shown(pull.body)}`
  const place = `${repo}#${pull.number}`

  return left.flatMap(name => {
    const same = packages.get(name)!.repo === repo

    if (same && pull.headRefName === required(packages, name, 'slug')) {
      return [`${name}: its branch merged as ${place}`]
    }

    return namesPackage(text, name) ? [`${name}: named in the merged ${place}`] : []
  })
}

/** Returns the packages that a ledger line about a merge names. */
function lineSigns(left: string[], line: string): string[] {
  if (!line.includes(' merged ')) {
    return []
  }

  return left
    .filter(name => namesPackage(line, name))
    .map(name => `${name}: in the ledger: ${firstPart(strip(line), 90)}`)
}

/**
 * Tells if an agent works in a worktree or can do so. An agent of an unlisted
 * run gives "not known", which counts. Stops when the transcripts are not
 * there: no answer must not read as "no agent".
 */
async function hasAgent(slug: string): Promise<boolean> {
  const { kind } = await askAgents(slug)

  if (kind === 'broken') {
    throw new Stop(1)
  }

  return kind !== 'no'
}

/** Returns each solo package whose run ended and that has no record. */
async function soloSigns(
  { packages, state }: Plan,
  left: string[],
): Promise<string[]> {
  const solo = left.filter(
    name => packages.get(name)!.kind === 'solo' && state.launched.has(name),
  )
  const signs: string[] = []

  for (const name of solo) {
    if (!await hasAgent(required(packages, name, 'slug'))) {
      const id = state.launched.get(name)
      signs.push(`${name}: its run ${id} ended. Read the report, then `
        + `plan.ts done solo:${id} ${name}`)
    }
  }

  return signs
}

/** Prints each package with a sign of a delivery and no record of it. */
export async function audit(plan: Plan, output: Output = terminal): Promise<number> {
  const left = leftOf(plan)
  const repos = sortedSet(left.map(name => required(plan.packages, name, 'repo')))
  const pulls = await pullsByRepo(plan, repos)

  const signs = [...pulls].flatMap(
    ([repo, items]) => items.flatMap(pull => pullSigns(plan, left, repo, pull)),
  )
  signs.push(...ledgerLines(plan.config).flatMap(line => lineSigns(left, line)))
  signs.push(...await soloSigns(plan, left))

  output.say(signs.join('\n') || 'no delivery without a record')
  return signs.length > 0 ? 1 : 0
}
