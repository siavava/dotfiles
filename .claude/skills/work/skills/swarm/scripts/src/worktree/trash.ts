/** `worktree.ts trash`: the end of what `clear` moved. */
import { lstatSync, readdirSync } from 'node:fs'

import { freeText } from '@skills/common/files'
import { wholeNumber } from '@skills/common/numbers'
import { terminal } from '@skills/common/output'

import type { Config } from '#config'

import { removeTree } from './files.ts'

/** Hours that a folder stays in the trash. */
const KEEP_HOURS = 24

/**
 * Returns the time in the name of a folder that `clear` made, in seconds, or
 * null for the name of another folder, which must stay.
 */
export function trashTime(name: string): number | null {
  const [, seconds] = /^[A-Za-z0-9._-]+-([0-9]{10})$/.exec(name) ?? []
  return seconds === undefined ? null : Number(seconds)
}

/**
 * Returns the names in the trash, without hidden ones. No trash folder gives an
 * empty list.
 */
function trashNames(trash: string): string[] {
  try {
    return readdirSync(trash).filter(name => !name.startsWith('.'))
  } catch {
    return []
  }
}

/** Tells if a path is a folder and not a link to one. */
function isOwnFolder(path: string): boolean {
  return lstatSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false
}

/**
 * Removes each folder of the trash after the hours, and only the build output
 * of a newer one.
 */
export function emptyTrash(config: Config, hours = ''): number {
  const trash = `${config.worktrees}/.trash`
  const age = wholeNumber(hours || String(KEEP_HOURS), 'the number of hours') * 3600
  const oldest = Math.floor(Date.now() / 1000) - age
  let kept = 0

  for (const name of trashNames(trash)) {
    const time = trashTime(name)

    if (time === null || !isOwnFolder(`${trash}/${name}`)) {
      continue
    }

    if (time <= oldest) {
      removeTree(`${trash}/${name}`)
    } else {
      removeTree(`${trash}/${name}/build`)
      kept++
    }
  }

  terminal.say(`trash: ${kept} folders kept, free: ${freeText(config.disk_path)} GiB`)
  return 0
}
