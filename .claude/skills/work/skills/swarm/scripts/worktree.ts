#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * usage: worktree.ts make <repo>:<slug>[:<start>] ...
 *        worktree.ts clear <repo> <slug> <pr or word> <head>
 *        worktree.ts later
 *        worktree.ts trash [hours]
 *
 * make   Makes one worktree for each package at <worktrees>/<slug>/<repo>. The
 *        start is a branch or a commit, by default the base branch on origin.
 * clear  Moves the folders of a finished package to the trash and removes its
 *        local branch. The head is the commit that merged, or for a solo package
 *        or a join the last commit that you read. refs/keep/<slug> keeps it. It
 *        stops when an agent works there, or when the folder or the branch holds
 *        something that the head does not.
 * later  Clears each merged package of later.txt whose agent ended, then empties
 *        the old part of the trash.
 * trash  Removes the build output in the trash, and each whole folder after 24
 *        hours or the hours that you give.
 */
import { openConfig } from './lib/config.ts'
import { runMain } from './lib/stop.ts'
import { usage } from './lib/usage.ts'
import { clearOne } from './lib/worktree-clear.ts'
import { clearLater } from './lib/worktree-later.ts'
import { makeAll } from './lib/worktree-make.ts'
import { emptyTrash } from './lib/worktree-trash.ts'

function make(args: string[]): Promise<number> {
  const config = openConfig()
  return args.length > 0 ? makeAll(config, args) : usage()
}

function clear(args: string[]): Promise<number> {
  const config = openConfig()
  const [repo = '', slug = '', id = '', head = ''] = args
  return args.length === 4 ? clearOne(config, { repo, slug, id, head }) : usage()
}

async function main(): Promise<number> {
  const [command, ...args] = process.argv.slice(2)

  switch (command) {
    case 'make':
      return make(args)
    case 'clear':
      return clear(args)
    case 'later':
      return clearLater(openConfig())
    case 'trash':
      return emptyTrash(openConfig(), args[0])
    default:
      return usage()
  }
}

if (import.meta.main) {
  await runMain(main)
}
