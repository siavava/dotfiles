#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * List every git checkout in a folder that has commits ahead of its remote's
 * default branch, commits its upstream lacks, or a dirty tree. The folder
 * itself counts, as ".", and so does each folder up to six levels below it.
 * Prints nothing for checkouts with nothing to land.
 *
 * usage: unpushed.ts <folder> [<checkout name> ...]
 * With names, only checkouts whose folder has one of these names count.
 *
 * A folder or checkout that cannot be read, or whose origin does not answer,
 * gives a line "<path> FAULT <reason>" and the exit code 1. The search does not
 * enter node_modules or .git. It follows a link only directly below the folder.
 */
import { relative, resolve } from 'node:path'

import { runMain, terminal } from '@skills/common/output'
import { usage } from '@skills/common/usage'

import { findCheckouts, isWanted, lineOf } from '#unpushed'

async function main(): Promise<number> {
  const [folder, ...names] = process.argv.slice(2)
  const root = resolve(folder || usage())
  let code = 0

  for (const place of findCheckouts(root).filter(item => isWanted(item, names))) {
    const line = await lineOf(place)

    if (line !== '') {
      terminal.say(`${relative(root, place.path) || '.'} ${line}`)
    }

    if (line.startsWith('FAULT')) {
      code = 1
    }
  }

  return code
}

if (import.meta.main) {
  await runMain(main)
}
