/** Parts that the tests share. Nothing here writes outside of a temp folder. */
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { constants, tmpdir } from 'node:os'
import { join } from 'node:path'

import type { WorkflowRun } from '../lib/runs.ts'

/** The folder with the scripts. */
export const SCRIPTS = join(import.meta.dir, '..')

/** What a program printed, and its exit code. */
export interface Ended {
  code: number | null
  stdout: string
  stderr: string
}

/** Makes a temporary folder. Give it to `removeFolder` after the tests. */
export function makeFolder(): string {
  return realpathSync(mkdtempSync(join(tmpdir(), 'swarm-ts-')))
}

export function removeFolder(folder: string): void {
  rmSync(folder, { recursive: true, force: true })
}

/** Runs a program with no input. `undefined` removes a variable. */
export function runProgram(
  command: readonly string[],
  env: Record<string, string | undefined> = {},
  cwd?: string,
): Ended {
  const [program = '', ...args] = command
  const all = { ...process.env, ...env }
  const { status, signal, stdout, stderr } = spawnSync(program, args, {
    cwd,
    env: Object.fromEntries(
      Object.entries(all).filter(([, value]) => value !== undefined),
    ),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 60_000,
  })

  // A shell shows a signal as 128 and its number.
  const code = signal ? 128 + constants.signals[signal] : status
  return { code, stdout, stderr }
}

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
