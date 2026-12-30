/** The commits and the changes of a branch in its worktree. */
import type { Config } from './config.ts'
import { firstLineWith, patternOf } from './pattern.ts'
import { countLines, countLinesDown } from './pr-text.ts'
import { linesHere, textHere, type Branch } from './pr-tree.ts'
import { eachWith } from './text.ts'

/** The most areas that the facts show. */
const AREAS = 14

/** Returns the area of a path: its first two folders, or its first part. */
export function areaOf(path: string): string {
  const parts = path.split('/')
  return parts.length > 2 ? `${parts[0]}/${parts[1]}` : parts[0]!
}

/**
 * Returns `<hash>=<mark>` for each commit of an author with no good signature.
 * A row is `<mark> <hash> <email>`, and the mark `G` is a good signature.
 */
export function unsignedOf(rows: readonly string[], author: string): string[] {
  return rows
    .map(row => row.split(' '))
    .filter(([mark, , email = '']) => email === author && mark !== 'G')
    .map(([mark, hash]) => `${hash}=${mark}`)
}

/**
 * Counts the added lines of a diff that are longer than a limit. The length is
 * in bytes, so a letter with an accent counts as two.
 */
export function countLongLines(diff: readonly string[], limit: number): number {
  return diff
    .filter(line => line.startsWith('+') && !line.startsWith('+++'))
    .filter(line => Buffer.byteLength(line) > limit + 1)
    .length
}

/** Prints the state of the worktree, the commits and the changes. */
export async function reportBranch(branch: Branch, config: Config): Promise<void> {
  await reportWorktree(branch)
  await reportCommits(branch, config)
  await reportChanges(branch, config.max_columns)
}

async function reportWorktree(branch: Branch): Promise<void> {
  const { report, head } = branch
  const here = await textHere(branch, 'rev-parse', 'HEAD')
  const dirty = await linesHere(branch, 'status', '--porcelain')

  if (here !== head) {
    report.fault(`the worktree is at ${here.slice(0, 8)}: a fix can be in progress`)
  }

  if (dirty.length > 0) {
    report.fault(`${dirty.length} files are not committed`)
  }
}

async function reportCommits(branch: Branch, config: Config): Promise<void> {
  const { report, base, head } = branch
  const range = `${base}..${head}`

  const signers = await linesHere(branch, 'log', '--format=%G? %ae', range)
  report.say(`commits: ${eachWith(countLines(signers), ';')}`)

  const me = await textHere(branch, 'config', 'user.email')
  const rows = await linesHere(branch, 'log', '--format=%G? %h %ae', range)
  const unsigned = unsignedOf(rows, me)

  if (unsigned.length > 0) {
    report.fault(
      `authored commits with no good signature: ${eachWith(unsigned, ' ')}`,
    )
  }

  const messages = await textHere(branch, 'log', '--format=%B', range)

  if (firstLineWith(patternOf(config, 'attribution_re'), messages) !== undefined) {
    report.fault('attribution in a commit')
  }
}

async function reportChanges(branch: Branch, columns: number): Promise<void> {
  const { report, base, head } = branch
  const range = `${base}...${head}`

  const long = countLongLines(await linesHere(branch, 'diff', range), columns)
  report.say(`added lines over ${columns} columns: ${long}`)
  report.say(`stat:${await textHere(branch, 'diff', '--shortstat', range)}`)

  const paths = await linesHere(branch, 'diff', '--name-only', range)
  const areas = countLinesDown(paths.map(areaOf)).slice(0, AREAS)
  report.say(`areas: ${eachWith(areas, ';')}`)
}
