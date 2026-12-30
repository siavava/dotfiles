/** The steps of `land.ts` after the merge. None of them stops the script. */
import { readFileSync } from 'node:fs'

import { reasonOf } from './files.ts'
import { fetchOrigin, gitCode, gitText } from './git.ts'
import { nameOf, type Landing } from './land-call.ts'
import { logLine } from './ledger.ts'
import { terminal } from './output.ts'
import { run } from './run.ts'
import { sibling } from './sibling.ts'
import { shellWords } from './text.ts'
import { clearOne } from './worktree-clear.ts'
import { addLater } from './worktree-later.ts'

/** Fetches origin and moves the clone to the new commit. */
export async function levelClone({ repo }: Landing): Promise<void> {
  if (!await fetchOrigin(repo.clone, { stdout: 'inherit' }, '--prune')) {
    terminal.say('!! git fetch failed')
  }

  if (repo.level_clone) {
    await moveClone(repo.clone, repo.base)
  }
}

/** Moves the clone only when it stands on the base branch and is clean. */
async function moveClone(clone: string, base: string): Promise<void> {
  const on = await gitText(clone, 'symbolic-ref', '-q', '--short', 'HEAD')

  if (on !== base || await gitText(clone, 'status', '--porcelain', '-uno') !== '') {
    terminal.say(`!! the clone is on ${on || 'no branch'} or has changes, `
      + 'and it was not levelled')
    return
  }

  if (await gitCode(clone, 'merge', '-q', '--ff-only', `origin/${base}`) !== 0) {
    terminal.say('!! the clone was not levelled')
  }
}

/** Branches that stand on this one need its last head for `join.ts squash`. */
export async function keepHead({ repo, slug, head }: Landing): Promise<void> {
  const ref = `refs/keep/${slug}`

  if (await gitCode(repo.clone, 'update-ref', ref, head) !== 0) {
    terminal.say(`!! ${ref} was not written`)
  }
}

/** Tells if the text of the ids names a package. */
export function hasIds(ids: string): boolean {
  return ids.replaceAll(' ', '') !== ''
}

/** Runs a command of the plan with the packages, and returns its exit code. */
export async function planWith(
  command: 'check-done' | 'landed',
  landing: Landing,
  ids: string,
): Promise<number> {
  const { code } = await run(
    [...sibling('plan'), command, nameOf(landing), ...shellWords(ids)],
    { stdout: 'inherit' },
  )

  return code
}

/** Records what the pull request delivered. */
export async function recordPackages(landing: Landing, ids: string): Promise<void> {
  if (!hasIds(ids)) {
    terminal.say('no package recorded')
    return
  }

  if (await planWith('landed', landing, ids) !== 0) {
    terminal.say('!! the packages were not recorded')
  }
}

/** Removes the worktree or notes it for later. Returns what the ledger says. */
export async function clearWorktree(landing: Landing): Promise<string> {
  const { config, repo, slug, id, head } = landing
  const finished = { repo: repo.name, slug, id, head }

  if (await clearOne(config, finished) === 0) {
    return 'Worktree removed'
  }

  addLater(config, finished)
  return 'The worktree stays for now'
}

/** Returns the ledger text of a merge. `plan.ts restore` reads this form. */
export function mergeLine(
  landing: Landing,
  squash: string,
  ids: string,
  place: string,
): string {
  const { note, word, reason } = landing
  const packages = ids === '' ? '' : `[${ids.replace(/ $/, '')}] `
  const user = word === '' ? '' : `The user: "${word}"`
  const read = reason === '' ? '' : ` Read as no wait: ${reason}`

  return `merged ${nameOf(landing)} ${squash.slice(0, 8)}: ${packages}${note}. `
    + `${place} ${user}${read}`
}

/** Returns the text of the ledger. After an error it prints the reason. */
function ledgerText(path: string): string {
  try {
    return readFileSync(path, 'utf8')
  } catch (error) {
    terminal.warn(`grep: ${path}: ${reasonOf(error)}`)
    return ''
  }
}

/** Writes the merge to the ledger one time. */
export function writeMerge(
  landing: Landing,
  squash: string,
  ids: string,
  place: string,
): void {
  const { config } = landing

  if (ledgerText(config.ledger).includes(` merged ${nameOf(landing)} `)) {
    terminal.say('the ledger already has the merge')
    return
  }

  logLine(config, mergeLine(landing, squash, ids, place))
}

/** Prints the packages that can start now. */
export async function showReady(): Promise<void> {
  const { stdout } = await run([...sibling('plan'), 'next'])

  for (const line of stdout.split('\n').filter(text => text.startsWith('READY'))) {
    terminal.say(line)
  }
}
