#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * usage: join.ts prove <repo> join-<name> <branch> <branch> ... [-- <command>]
 *        join.ts same <repo> join-<name>
 *        join.ts squash <repo> <slug> <last head of the lower branch> <squash>
 *
 * prove   Merges the base branch and then the branches on origin, in the order
 *         given, in a worktree of its own, and runs the command on the combined
 *         tree. With no command it only shows the conflicts. PROVE_MINUTES
 *         limits the command (60).
 * same    Tells if the base branch now has the proven tree.
 * squash  Joins a stacked branch to the base branch after the squash merge of
 *         the branch below it. The base branch can have other commits before the
 *         squash. land.ts keeps the last head of each merged branch at
 *         refs/keep/<slug>. It stops while an agent works in the worktree,
 *         because it moves HEAD there.
 *
 * Each form makes commits only and does not push. After a conflict, resolve and
 * commit in the worktree, then run the same line again.
 */
import { openConfig, useRepo } from './lib/config.ts'
import { joinOf, type Join } from './lib/join-merge.ts'
import { same } from './lib/join-proof.ts'
import { prove } from './lib/join-prove.ts'
import { joinSquash } from './lib/join-squash.ts'
import { checkSlug } from './lib/slug.ts'
import { runMain } from './lib/stop.ts'
import { usage } from './lib/usage.ts'

type Form = (join: Join, args: readonly string[]) => Promise<number>

/** Returns the work of a command, or null for a form that does not exist. */
function formOf(command: string, count: number): Form | null {
  if (command === 'prove') {
    return prove
  }

  if (command === 'same' && count === 0) {
    return same
  }

  if (command === 'squash' && count === 2) {
    return (join, [lower = '', squash = '']) => joinSquash(join, lower, squash)
  }

  return null
}

async function main(): Promise<number> {
  const [command = '', name = '', slug, ...args] = process.argv.slice(2)
  const form = formOf(command, args.length)

  if (slug === undefined || form === null) {
    usage()
  }

  checkSlug(slug)
  const config = openConfig()
  return form(joinOf(config, useRepo(config, name), slug), args)
}

if (import.meta.main) {
  await runMain(main)
}
