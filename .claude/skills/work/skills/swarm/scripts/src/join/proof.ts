/** `join.ts same`, and the files that `join.ts prove` writes. */
import { existsSync, readFileSync } from 'node:fs'

import { Stop, terminal } from '@skills/common/output'
import { gitText } from '@skills/common/process'
import { fieldsOf, linesOf } from '@skills/common/text'

import { requireFetch, stop, type Join } from './merge.ts'

/** A branch and the commit of it that a join took. */
export interface Head {
  name: string
  commit: string
}

/** What a proof records. */
export interface Proof {
  /** The tree that the command tested. */
  tree: string
  /** The commit of the base branch in that tree. */
  base: string
  heads: readonly Head[]
  command: readonly string[]
}

/** Returns the text of a proof. */
export function proofText({ tree, base, heads, command }: Proof): string {
  const branches = heads.map(({ name, commit }) => `branch ${name} ${commit}`)
  return [`tree ${tree}`, `base ${base}`, ...branches, `command ${command.join(' ')}`, '']
    .join('\n')
}

/** Returns the tree that a proof names. */
export function provenTree(text: string): string {
  return linesOf(text)
    .filter(line => line.startsWith('tree '))
    .map(line => line.slice('tree '.length))
    .join('\n')
}

/** Reads the list of the branches that a join holds. */
export function headsIn(text: string): Head[] {
  return linesOf(text)
    .map(line => fieldsOf(line, 2))
    .map(([name = '', commit = '']) => ({ name, commit }))
    .filter(({ name }) => name !== '')
}

/** Returns the path of a file that `prove` writes for a join. */
export function joinFile(join: Join, kind: 'proof' | 'held' | 'log'): string {
  return `${join.config.scratch}/${join.repo.name}-${join.slug}.${kind}`
}

/**
 * Checks the name of the join, fetches origin, and returns the commit of the
 * base branch. `prove` commits in the worktree, so the name must be one that no
 * package can have.
 */
export async function openJoin({ repo, slug }: Join): Promise<string> {
  if (!/^join-./.test(slug)) {
    stop(`'${slug}' is not a name join-<name>`)
  }

  await requireFetch(repo.clone)
  return gitText(repo.clone, 'rev-parse', `origin/${repo.base}`)
}

/** Tells if the base branch now has the proven tree. */
export async function same(join: Join): Promise<number> {
  const { repo } = join
  const base = await openJoin(join)
  const record = joinFile(join, 'proof')
  const text = existsSync(record) ? readFileSync(record, 'utf8') : ''

  if (text === '') {
    stop(`no proof at ${record}`)
  }

  const proven = provenTree(text)
  const now = await gitText(repo.clone, 'rev-parse', `${base}^{tree}`)

  if (proven !== now) {
    throw new Stop(1, `NOT the proven tree: ${now.slice(0, 8)} on ${repo.base}, `
      + `${proven.slice(0, 8)} in the proof`)
  }

  terminal.say(`same tree ${now.slice(0, 8)}`)
  return 0
}
