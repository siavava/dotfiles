import { afterAll, expect, test } from 'bun:test'
import { closeSync, openSync, readFileSync } from 'node:fs'

import { holdOutput } from '../../src/output/index.ts'
import { ranTooLong, run } from '../../src/process/index.ts'
import { makeFolder, removeFolder } from '../../src/testing/index.ts'
import { chomp } from '../../src/text/index.ts'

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
  expect(ranTooLong(now.code)).toBe(code > 100)
}, 10_000)

test('a program that does not exist gives 127', async () => {
  const { code, stderr } = await run(['no-such-program'], { stderr: 'keep' })
  expect(code).toBe(127)
  expect(stderr).toBe('no-such-program: command not found\n')
})

test('the limit also ends what the program started', async () => {
  const { code, stdout } = await run(bash('sleep 30 & echo $!; wait'), { seconds: 1 })
  expect(code).toBe(124)
  expect(() => process.kill(Number(chomp(stdout)), 0)).toThrow()
})

test('latin1 keeps each byte as one character', async () => {
  const { stdout } = await run(['printf', '\\303\\251'], { encoding: 'latin1' })
  expect(stdout).toBe('\u00c3\u00a9')
})
