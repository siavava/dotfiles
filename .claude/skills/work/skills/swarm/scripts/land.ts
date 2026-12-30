#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * usage: land.ts [option ...] <repo> <pr> <slug> <head> "<note>" [id ...]
 *
 * Merges one pull request at the full hash that "pr.ts facts" printed. Then
 * it levels the clone, records the packages, removes the worktree or notes it
 * for later, and writes the ledger. Name each package that the pull request
 * delivers. With no id, the package of the branch is recorded.
 *   --word "<text>"       the user's words that allow this merge. Required when
 *                         the repository has "merge": "ask", and with --local
 *   --not-a-wait "<why>"  you read the "??" line, and it is not a request
 *   --local               a comment proves the jobs that GitHub did not start
 *   --after               the merge is done: do only the steps after it
 * Give the call 10 minutes. After a stop in the middle, use --after.
 */
import { freeText } from '@skills/common/files'
import { checkPullNumber } from '@skills/common/numbers'
import { runMain, terminal } from '@skills/common/output'
import { run } from '@skills/common/process'
import { usage } from '@skills/common/usage'

import { openConfig, useRepo } from '#config'
import {
  clearWorktree,
  hasIds,
  keepHead,
  levelClone,
  mergeIt,
  parseOptions,
  planWith,
  recordPackages,
  requireMerged,
  showReady,
  stopLanding,
  writeMerge,
  type Landing,
} from '#land'
import { sibling } from '#sibling'
import { checkSlug } from '#slug'

/** Returns the packages of the branch, with a space after each one. */
async function idsOfBranch({ repo, slug }: Landing): Promise<string> {
  const { stdout } = await run([...sibling('plan'), 'id', repo.name, slug])
  return stdout.replaceAll('\n', ' ')
}

/** Returns the packages to record. A wrong one stops before the merge. */
async function checkedIds(landing: Landing, given: string): Promise<string> {
  const ids = given || await idsOfBranch(landing)

  if (hasIds(ids) && await planWith('check-done', landing, ids) !== 0) {
    stopLanding(landing, 'a package id is wrong')
  }

  return ids
}

/** Merges the pull request, and does each step after the merge. */
async function land(landing: Landing, given: string): Promise<number> {
  if (!/^[0-9a-f]{40}$/.test(landing.head)) {
    stopLanding(landing, 'give the full hash of the head that you read')
  }

  const ids = await checkedIds(landing, given)

  if (!landing.after) {
    await mergeIt(landing)
  }

  const squash = await requireMerged(landing)
  await levelClone(landing)
  await keepHead(landing)
  await recordPackages(landing, ids)
  writeMerge(landing, squash, ids, await clearWorktree(landing))
  await showReady()
  terminal.say(`free: ${freeText(landing.config.disk_path)} GiB`)
  return 0
}

async function main(): Promise<number> {
  const { options, rest } = parseOptions(process.argv.slice(2))
  const [name = '', id = '', slug = '', head = '', note, ...ids] = rest

  if (note === undefined) {
    usage()
  }

  checkSlug(slug)
  checkPullNumber(id)
  const config = openConfig()
  const repo = useRepo(config, name)
  return land({ ...options, config, repo, id, slug, head, note }, ids.join(' '))
}

if (import.meta.main) {
  await runMain(main)
}
