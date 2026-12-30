import { afterAll, expect, test } from 'bun:test'

import {
  askGh,
  fetchOrigin,
  GhFault,
  ghList,
  ghObject,
  ghPages,
  git,
  gitInTime,
  orNull,
  type RunOptions,
} from '../../src/process/index.ts'
import {
  installGh,
  makeFolder,
  putAnswers,
  removeFolder,
  type Answer,
} from '../../src/testing/index.ts'

const root = makeFolder()
afterAll(() => removeFolder(root))

/** Prepares one answer, and returns the options for a call that gets it. */
function answering(answer: Answer): RunOptions {
  installGh(`${root}/bin`, 'answers')
  putAnswers(root, { 'pr view 5': [answer] })
  const env = { FAKE_GH: root, PATH: `${root}/bin:${process.env.PATH}` }
  return { env, stderr: 'keep' }
}

const VIEW = ['pr', 'view', '5', '--json', 'state']

test('git and gh', async () => {
  expect((await git(['--version'])).stdout).toStartWith('git version')
  expect((await gitInTime(['--version'])).code).toBe(0)
  expect((await askGh(['--version'], { env: { GH_CONFIG_DIR: root } })).stdout)
    .toStartWith('gh version')
})

test('GH_SECONDS sets the limit', async () => {
  process.env.GH_SECONDS = 'x'

  try {
    expect(() => askGh(['--version'])).toThrow('GH_SECONDS is not a number of seconds')
    expect((await askGh(['--version'], { seconds: 9 })).code).toBe(0)
    process.env.GH_SECONDS = ' '
    expect(() => askGh(['--version'])).toThrow('GH_SECONDS is not a number of seconds')
  } finally {
    delete process.env.GH_SECONDS
  }
})

test('the forms of an answer', async () => {
  expect(await ghObject(VIEW, answering({ json: { state: 'OPEN' } })))
    .toEqual({ state: 'OPEN' })
  expect(await ghList(VIEW, answering({ text: '[1,2][3]' }))).toEqual([1, 2, 3] as never)
  expect(await ghPages(VIEW, answering({ text: '{"a":1}{"a":2}' })))
    .toEqual([{ a: 1 }, { a: 2 }])
})

test.each<[Answer, string]>([
  [{ code: 4, stderr: ' not\n logged in ' }, 'gh pr view 5 failed with exit code 4: not logged in'],
  [{ code: 1 }, 'gh pr view 5 failed with exit code 1'],
  [{ text: '<html>' }, 'gh pr view 5 gave an answer that is not JSON'],
  [{ text: '[]' }, 'gh pr view 5 gave no JSON object'],
  [{ text: 'null' }, 'gh pr view 5 gave no JSON object'],
  [{ text: '' }, 'gh pr view 5 gave no JSON object'],
])('no good answer: %j', async (answer, text) => {
  const asked = ghObject(VIEW, answering(answer))
  await expect(asked).rejects.toThrow(new GhFault(text))
  expect(await orNull(ghObject(VIEW, answering(answer)))).toBeNull()
})

test('no list, and an error that is not from gh', async () => {
  await expect(ghList(VIEW, answering({ json: {} }))).rejects.toThrow('gave no JSON list')
  await expect(orNull(Promise.reject(new TypeError('odd')))).rejects.toThrow('odd')
})

test('gh that is not installed, and one that gives no answer', async () => {
  await expect(ghObject(VIEW, { env: { PATH: '/no/such' }, stderr: 'keep' }))
    .rejects.toThrow('gh is not installed')
  await expect(ghObject(VIEW, { ...answering({}), seconds: 0.001 }))
    .rejects.toThrow('gh pr view 5 gave no answer in 0.001 seconds')
})

test('a fetch that fails gives false', async () => {
  expect(await fetchOrigin(root, { stdout: 'drop', stderr: 'drop' })).toBe(false)
})
