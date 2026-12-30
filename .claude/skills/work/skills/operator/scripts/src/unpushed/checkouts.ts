/** The checkouts below a folder, and what they have to land. */
import { readdirSync, realpathSync, statSync } from 'node:fs'
import type { Dirent } from 'node:fs'

import { reasonOf } from '@skills/common/files'
import { fetchOrigin, git } from '@skills/common/process'
import { byLocale, chomp, linesOf } from '@skills/common/text'

/** How many folders below the root the search goes. */
const DEPTH = 6

const SKIPPED = ['.git', 'node_modules']

/** A checkout, or a folder that the search cannot read. */
export interface Place {
  path: string
  fault?: string
}

/** What a checkout has to land. An empty count is a question git refused. */
export interface Checkout {
  branch: string
  ahead: string
  /** The commits that the remote upstream lacks, or "-" without one. */
  unpushed: string
  dirty: number
  /** False if origin gave no answer, so the counts can be old. */
  fetched: boolean
}

/**
 * Finds the root and each folder below it that has a .git: a folder in a clone,
 * a file in a worktree. A parent comes before the checkouts in it. A link
 * directly below the root is followed, and each other link is not.
 */
export function findCheckouts(root: string): Place[] {
  const seen = new Set<string>()

  return placesIn(root, 0).filter(({ path, fault }) => {
    if (fault !== undefined) {
      return true
    }

    const real = realpathSync(path)
    const isNew = !seen.has(real)
    seen.add(real)

    return isNew
  })
}

function placesIn(folder: string, depth: number): Place[] {
  let entries: Dirent[]

  try {
    entries = readdirSync(folder, { withFileTypes: true })
  } catch (error) {
    return [{ path: folder, fault: reasonOf(error) }]
  }

  const isCheckout = entries.some(({ name }) => name === '.git')
  const here = isCheckout ? [{ path: folder }] : []

  if (depth === DEPTH) {
    return here
  }

  const below = entries
    .filter(({ name }) => !SKIPPED.includes(name))
    .filter(entry => {
      return entry.isDirectory()
        || (depth === 0 && isFolderLink(entry, folder))
    })
    .map(({ name }) => name)
    .sort(byLocale)
    .flatMap(name => placesIn(`${folder}/${name}`, depth + 1))

  return [...here, ...below]
}

function isFolderLink(entry: Dirent, folder: string): boolean {
  try {
    return entry.isSymbolicLink()
      && statSync(`${folder}/${entry.name}`).isDirectory()
  } catch {
    return false
  }
}

/** Reads the state of a checkout after a fetch. Throws if git cannot. */
export async function readCheckout(path: string): Promise<Checkout> {
  const ask: Ask = async (...args) => {
    const { code, stdout } = await git(args, { cwd: path, stderr: 'drop' })
    return { code, text: chomp(stdout) }
  }

  await checkTop(ask)
  const fetched = await fetchOrigin(path, { stdout: 'drop', stderr: 'drop' })
  const status = await ask('status', '--short', '--untracked-files=normal')

  if (status.code !== 0) {
    throw new Error(`git status failed with exit code ${status.code}`)
  }

  const upstream = await remoteUpstream(ask)
  const branch = await ask('rev-parse', '--abbrev-ref', 'HEAD')

  return {
    branch: branch.text,
    ahead: await countSince(ask, await defaultBranch(ask)),
    unpushed: upstream === '' ? '-' : await countSince(ask, upstream),
    dirty: linesOf(status.text).length,
    fetched,
  }
}

/** Asks git in a checkout. */
type Ask = (...args: string[]) => Promise<{ code: number, text: string }>

/** Git reads an outer checkout when the .git of a folder is not valid. */
async function checkTop(ask: Ask): Promise<void> {
  const { code, text } = await ask('rev-parse', '--show-cdup')

  if (code !== 0 || text !== '') {
    throw new Error('git cannot read this checkout')
  }
}

async function defaultBranch(ask: Ask): Promise<string> {
  const head = await ask(
    'symbolic-ref',
    '-q',
    '--short',
    'refs/remotes/origin/HEAD',
  )

  return head.code === 0 ? head.text : 'origin/main'
}

/** An upstream that is a local branch does not put a commit on a remote. */
async function remoteUpstream(ask: Ask): Promise<string> {
  const { text } = await ask('rev-parse', '--symbolic-full-name', '@{u}')

  return text.startsWith('refs/heads/') ? '' : text
}

async function countSince(ask: Ask, ref: string): Promise<string> {
  const { text } = await ask('rev-list', '--count', `${ref}..HEAD`)
  return text
}

/** True if a checkout has no commits to land and a clean tree. */
export function isLanded(checkout: Checkout): boolean {
  if (checkout.dirty !== 0) {
    return false
  }

  return checkout.unpushed === '0'
    || (checkout.unpushed === '-' && checkout.ahead === '0')
}
