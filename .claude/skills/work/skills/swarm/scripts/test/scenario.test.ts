/**
 * The scripts together, from the first configuration to the last cleanup. The
 * cases share one world and build on each other, so `bun test -t <name>` does
 * not work here: it skips the steps of the cases before.
 */
import { afterAll, describe } from 'bun:test'

import { configAndPlan } from './scenario/01-config.ts'
import { worktreesAndRuns } from './scenario/02-worktrees.ts'
import { agents } from './scenario/03-agents.ts'
import { mergeCheck } from './scenario/04-merge-check.ts'
import { merge } from './scenario/05-merge.ts'
import { cleanup } from './scenario/06-cleanup.ts'
import { World } from './scenario/world.ts'

describe('scenario', () => {
  const world = new World()

  afterAll(() => world.remove())

  configAndPlan(world)
  worktreesAndRuns(world)
  agents(world)
  mergeCheck(world)
  merge(world)
  cleanup(world)
})
