/** The search for deliveries that nobody recorded. */
import { askAgents } from './agents-answer.ts'
import { findRepo } from './config.ts'
import { terminal, type Output } from './output.ts'
import { required } from './plan-packages.ts'
import { ledgerLines, leftOf, type Plan } from './plan-state.ts'
import { shown, WORD } from './plan-values.ts'
import { askGh, TIMED_OUT } from './run.ts'
import { fail, Stop } from './stop.ts'
import { firstPart, sortedSet, splitWords, strip } from './text.ts'

/** The fields of a merged pull request that the audit reads. */
export interface MergedPull {
  number: number
  headRefName: string
  title: string
  body: string | null
}

/** The limit of time for one list of pull requests. */
const GH_SECONDS = 120

/** The exit code of a program that the limit of time had to kill. */
const KILLED = 137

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
async function mergedPulls(gh: string): Promise<MergedPull[]> {
  if (!Bun.which('gh')) {
    throw new Error('gh is not installed')
  }

  const { code, stdout, stderr } = await askGh([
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
  ], { seconds: GH_SECONDS, stderr: 'keep' })

  if (code === TIMED_OUT || code === KILLED) {
    throw new Error(`gh gave no answer in ${GH_SECONDS} seconds`)
  }

  if (code !== 0) {
    const reason = splitWords(firstPart(strip(stderr), 200)).join(' ')
    throw new Error(`gh: ${reason || `exit code ${code}`}`)
  }

  return pullsIn(stdout)
}

/** Returns the pull requests in an answer of gh. */
function pullsIn(answer: string): MergedPull[] {
  let read: unknown

  try {
    read = JSON.parse(answer)
  } catch {
    read = null
  }

  if (!Array.isArray(read)) {
    throw new Error('gh gave an answer that is not a list')
  }

  return read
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
