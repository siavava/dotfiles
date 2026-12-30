/** The workflow runs that allow a merge. */
import { afterAll, expect, test } from 'bun:test'
import { chmodSync, writeFileSync } from 'node:fs'

import { makeFolder, removeFolder } from '@skills/common/testing'

import { faultOfRuns, runsFault, type WorkflowRun } from '#pr'

import { workflowRun } from '../../support/fixture.ts'

const red = { conclusion: 'failure' }
const waits = { status: 'queued', conclusion: null }

/** Name, the runs, and why they do not allow a merge. */
const CASES: [string, Partial<WorkflowRun>[], string][] = [
  ['no run', [], ''],
  ['green', [{}, { id: 2, workflow_id: 2, conclusion: 'neutral' }], ''],
  ['a red run', [{ ...red, name: 'E 2 E' }], 'a workflow run is red: E 2 E '],
  ['a red run with a newer green one', [{ id: 2 }, { id: 1, ...red }], ''],
  ['a red run after a green one', [{ id: 2, ...red }, { id: 1 }], 'a workflow run is red: CI '],
  [
    'a red run of another event',
    [{ id: 2 }, { ...red, event: 'push' }],
    'a workflow run is red: CI ',
  ],
  ['runs that wait', [waits, { id: 2, ...waits, name: 'b' }], 'a workflow run did not end: CI b '],
  ['a run that waits with a newer one', [waits, { id: 2 }], 'a workflow run did not end: CI '],
  [
    'an old red run with the word true in its name',
    [{ id: 2, name: 'if true then' }, { ...red, name: 'if true then' }],
    '',
  ],
]

const root = makeFolder()
afterAll(() => removeFolder(root))

test.each(CASES)('%s', (_, fields, text) => {
  expect(faultOfRuns(fields.map(workflowRun))).toBe(text)
})

test('an answer with no list of runs does not allow a merge', async () => {
  const { PATH } = process.env
  writeFileSync(`${root}/gh`, `#!/usr/bin/env -S bun --no-env-file --config=/dev/null
console.log('{}')
`)
  chmodSync(`${root}/gh`, 0o755)
  process.env.PATH = `${root}:${PATH}`

  try {
    expect(await runsFault('a/b', 'abc')).toBe('no answer about the workflow runs')
  } finally {
    process.env.PATH = PATH
  }
})
