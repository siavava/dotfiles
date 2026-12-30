/** The configuration, the usage texts, the starter files and the plan. */
import { copyFileSync, renameSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve } from 'node:path'

import { SCRIPTS } from '../helpers.ts'
import type { World } from './world.ts'

function configCases(world: World): void {
  world.check('config', 0, /1 repositories, 0 faults/, () =>
    world.run('config.ts', 'check'))
  world.check('no-config', 2, /set SWARM_CONFIG/, () =>
    world.runWith({ SWARM_CONFIG: undefined }, 'config.ts', 'check'))
  world.check('unknown-repo', 2, /no repository "web"/, () =>
    world.run('pr.ts', 'facts', 'web', '1', 'one'))
}

/** A command of several forms prints them when it gets no known form. */
function usageCases(world: World): void {
  world.check('usage-worktree', 2, /worktree.ts make <repo>/, () =>
    world.run('worktree.ts', 'tidy'))
  world.check('usage-pr', 2, /pr.ts ci/, () => world.run('pr.ts', 'merge'))
  world.check('usage-join', 2, /join.ts squash/, () =>
    world.run('join.ts', 'same', 'api'))
  world.check('usage-land', 2, /usage: land.ts/, () =>
    world.run('land.ts', 'api', '1'))
}

/** The files that a new swarm copies: only the scope files are not there. */
function starterCases(world: World): void {
  const starter = resolve(SCRIPTS, '../starter')
  const config = `${world.root}/starter.json`

  world.step(() => {
    copyFileSync(`${starter}/swarm.json`, config)
    world.put(config, 'packages', `${starter}/packages.json`)
    world.put(config, 'ledger', `${world.notes}/OPERATOR.md`)
  })
  // The file loads. A field that is wrong ends with 2.
  world.check('starter-config', 1, /"api": .* is not a git checkout/, () =>
    world.runWith({ SWARM_CONFIG: config }, 'config.ts', 'check'))
  world.check('starter-packages', 1, /^4 packages, 4 faults/, () =>
    world.runWith({ SWARM_CONFIG: config }, 'plan.ts', 'check'))
}

/** Each row: the case, the pattern, the place, its bad value, the exit code. */
function badConfigs(root: string): [string, RegExp, string, unknown, number][] {
  return [
    ['empty-clone', /not an absolute path/, 'repos.api.clone', '', 2],
    ['dots', /holds ".."/, 'worktrees', '/a/b/x/../..', 2],
    ['home', /holds \//, 'worktrees', homedir(), 2],
    ['above-clone', /holds \//, 'scratch', root, 2],
    ['no-checks', /min_checks/, 'repos.api.min_checks', 0, 2],
    ['no-word', /own words/, 'repos.api.word', '', 2],
    ['long-title', /title_max/, 'title_max', 90, 2],
    [
      'state-in-scratch',
      /a reboot can clear/,
      'state',
      `${root}/scratch/state`,
      1,
    ],
    [
      'transcripts',
      /no session folder/,
      'transcripts',
      '/no/such/subagents/workflows',
      1,
    ],
    [
      'password',
      /address with a password/,
      'machine',
      'postgres://me:hidden@localhost/x',
      1,
    ],
  ]
}

function badConfigCases(world: World): void {
  const bad = `${world.root}/bad.json`

  for (const [name, pattern, place, text, code] of badConfigs(world.root)) {
    world.step(() => {
      copyFileSync(`${world.notes}/swarm.json`, bad)
      world.put(bad, place, text)
    })
    world.check(`config-${name}`, code, pattern, () =>
      world.runWith({ SWARM_CONFIG: bad }, 'config.ts', 'check'))
  }
}

function planCases(world: World): void {
  const plan = (...args: string[]) => () => world.run('plan.ts', ...args)

  world.check('plan-check', 0, /7 packages, 0 faults/, plan('check'))
  world.check('plan-path', 0, /^8 h: A1 -> A2 -> A4/, plan('path'))
  world.check('plan-next', 0, /^READY A1 .*8 h/, plan('next'))
  world.check(
    'plan-unknown-id',
    2,
    /not in the package file/,
    plan('done', 'api#1', 'A9'),
  )
  world.check(
    'plan-gate-by-merge',
    2,
    /not in the package file/,
    plan('done', 'api#1', 'USER:flip'),
  )
  world.check(
    'plan-odd-source',
    2,
    /is not <repo#n>/,
    plan('done', 'web#1', 'A1'),
  )
  world.check(
    'plan-solo-source',
    2,
    /only a solo package/,
    plan('done', 'api#1', 'P1'),
  )
  world.check(
    'plan-no-words',
    2,
    /own words/,
    plan('answer', 'USER:flip', ' '),
  )
  world.check('plan-waits', 0, /^A1$/, plan('waits', 'api', 'two'))
}

/** One package file with three faults. */
function badPlanCases(world: World): void {
  const packages = `${world.notes}/packages.json`
  const good = `${world.root}/good.json`
  const check = () => world.run('plan.ts', 'check')

  world.step(() => {
    copyFileSync(packages, good)
    world.put(packages, 'A3.owns', ['src/one/b'])
    world.put(packages, 'A2.needs', ['A4'])
    world.put(packages, 'P1.slug', 'join-x')
  })
  world.check('plan-cycle', 1, /circular wait/, check)
  world.check('plan-overlap', 1, /A3 can run together and own/, check)
  world.check('plan-join-slug', 1, /"join-x" is not a slug/, check)
  world.step(() => renameSync(good, packages))
}

export function configAndPlan(world: World): void {
  configCases(world)
  usageCases(world)
  starterCases(world)
  badConfigCases(world)
  planCases(world)
  badPlanCases(world)
}
