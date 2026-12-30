/** The configuration and the values that the tests of the swarm share. */
import { mkdirSync, writeFileSync } from 'node:fs'

import type { WorkflowRun } from '#pr'

/** A configuration, as the object of `swarm.json`. */
export type Fixture = Record<string, any>

/** Makes the files of a good configuration below a folder. */
export function makeFixture(root: string): Fixture {
  const notes = `${root}/notes`

  for (const folder of [
    `${notes}/scopes`,
    `${notes}/operator`,
    `${root}/session/subagents/workflows`,
    `${root}/wt`,
    `${root}/api/.git`,
  ]) {
    mkdirSync(folder, { recursive: true })
  }

  writeFileSync(`${notes}/OPERATOR.md`, '# Operator ledger\n')
  writeFileSync(`${notes}/packages.json`, '{}')

  return {
    project: 'selftest',
    scratch: `${root}/scratch`,
    worktrees: `${root}/wt`,
    state: `${notes}/state`,
    ledger: `${notes}/OPERATOR.md`,
    transcripts: `${root}/session/subagents/workflows`,
    packages: `${notes}/packages.json`,
    scopes: `${notes}/scopes`,
    operator_skill: `${notes}/operator`,
    min_free_gib: 1,
    heavy_slots: 2,
    context: ['A test', 'project.'],
    repos: {
      api: {
        gh: 'example-org/api',
        clone: `${root}/api`,
        min_checks: 2,
        push: 'yes',
        merge: 'green',
        word: '"merge when green", a test',
        ci_wait_minutes: 1,
        gates: 'none',
        heavy: true,
        level_clone: true,
        pin_worktree: true,
      },
    },
  }
}

/** Returns a copy of a fixture with one value replaced or, with none, removed. */
export function changed(fixture: Fixture, place: string, value?: unknown): Fixture {
  const copy = structuredClone(fixture)
  const parents = place.split('.')
  const last = parents.pop()!
  const inner = parents.reduce((item, key) => item[key], copy)

  if (value === undefined) {
    delete inner[last]
  } else {
    inner[last] = value
  }

  return copy
}

/** Returns a workflow run that ended well, with some fields replaced. */
export function workflowRun(fields: Partial<WorkflowRun> = {}): WorkflowRun {
  return {
    id: 1,
    workflow_id: 1,
    event: 'pull_request',
    name: 'CI',
    status: 'completed',
    conclusion: 'success',
    ...fields,
  }
}
