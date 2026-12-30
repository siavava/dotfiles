/** `worktree.ts later`: the merged packages whose agent still worked. */
import {
  appendFileSync,
  existsSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs'

import { terminal } from '@skills/common/output'
import { fieldsOf, linesOf, sortUnique } from '@skills/common/text'

import type { Config } from '#config'

import { clearOne, type Finished } from './clear.ts'
import { emptyTrash } from './trash.ts'

function listOf(config: Config): string {
  return `${config.state}/later.txt`
}

/** Returns the row of a package in the list. */
export function rowOf({ repo, slug, id, head }: Finished): string {
  return `${repo} ${slug} ${id} ${head}`
}

/** Reads a row of the list. */
export function finishedOf(row: string): Finished {
  const [repo = '', slug = '', id = '', head = ''] = fieldsOf(row, 4)
  return { repo, slug, id, head }
}

/** Notes a package that `later` clears. */
export function addLater(config: Config, finished: Finished): void {
  appendFileSync(listOf(config), `${rowOf(finished)}\n`)
}

/** Takes a row off the list. Another script can add a row at any time. */
function dropRow(list: string, row: string): void {
  const rest = linesOf(readFileSync(list, 'utf8')).filter(line => line !== row)
  writeFileSync(`${list}.new`, rest.map(line => `${line}\n`).join(''))
  renameSync(`${list}.new`, list)
}

/**
 * Clears each package of the list whose agent ended, and then empties the old
 * part of the trash.
 */
export async function clearLater(config: Config): Promise<number> {
  const list = listOf(config)
  const text = existsSync(list) ? readFileSync(list, 'utf8') : ''

  for (const row of sortUnique(linesOf(text))) {
    const finished = finishedOf(row)

    if (await clearOne(config, finished) === 0) {
      dropRow(list, rowOf(finished))
      terminal.say(`cleared ${finished.repo} ${finished.slug}`)
    } else {
      terminal.say(`still there: ${finished.repo} ${finished.slug}`)
    }
  }

  return emptyTrash(config)
}
