import { afterAll, expect, test } from 'bun:test'
import { closeSync, openSync, readFileSync } from 'node:fs'

import { holdOutput } from '../lib/output.ts'
import { askGh, chomp, git, gitInTime, run } from '../lib/run.ts'
import { makeFolder, removeFolder } from './helpers.ts'

const root = makeFolder()
afterAll(() => removeFolder(root))

const bash = (text: string): string[] => ['bash', '-c', text]

test('keeps the output and gives the exit code', async () => {
  expect(await run(bash('echo a; echo b >&2; exit 3'), { stderr: 'keep' }))
    .toEqual({ code: 3, stdout: 'a\n', stderr: 'b\n' })
  expect(await run(bash('echo a; echo b >&2'), { stderr: 'merge' }))
    .toEqual({ code: 0, stdout: 'a\nb\n', stderr: '' })
})

test('gives the output to an Output or to a file', async () => {
  const output = holdOutput('merged')
  const result = await run(bash('echo a; echo b >&2'), { stdout: output, stderr: output })
  expect(result).toEqual({ code: 0, stdout: '', stderr: '' })
  expect(output.text()).toBe('a\nb\n')

  const file = openSync(`${root}/log`, 'w')
  await run(bash('echo a; echo b >&2'), { stdout: file, stderr: file })
  closeSync(file)
  expect(readFileSync(`${root}/log`, 'utf8')).toBe('a\nb\n')
})

test('stdin is empty, and no program prompts', async () => {
  const { stdout } = await run(
    bash('cat; echo "$GIT_TERMINAL_PROMPT $GH_PROMPT_DISABLED $MORE $PWD"'),
    { env: { MORE: 'x' }, cwd: root },
  )
  expect(stdout).toBe(`0 1 x ${root}\n`)
})

/** Programs with a limit of one second, and one more before the kill. */
test.each([
  ['a program that ends itself', 'exit 7', 7],
  ['the limit of time', 'sleep 20', 124],
  ['an own exit code after the limit', 'trap "exit 7" TERM; while :; do sleep 0.1; done', 124],
  ['a program that ignores the end', 'trap "" TERM; while :; do sleep 0.1; done', 137],
  ['a signal', 'kill -9 $$', 137],
])('%s', async (_, text, code) => {
  const now = await run(bash(text), { seconds: 1, killAfter: 1 })
  expect(now.code).toBe(code)
}, 10_000)

test('a program that does not exist gives 127', async () => {
  const { code, stderr } = await run(['no-such-program'], { stderr: 'keep' })
  expect(code).toBe(127)
  expect(stderr).toContain('no-such-program')
})

test('the limit also ends what the program started', async () => {
  const { code, stdout } = await run(bash('sleep 30 & echo $!; wait'), { seconds: 1 })
  expect(code).toBe(124)
  expect(() => process.kill(Number(chomp(stdout)), 0)).toThrow()
})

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
