import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs'

import {
  makeFolder,
  removeFolder,
  runProgram,
  type Ended,
} from '@skills/common/testing'

import { SCRIPTS } from '#sibling'

import { asLines, Expected, markPaths } from '../support/expected.ts'
import { changed, makeFixture, type Fixture } from '../support/fixture.ts'

const NEW = `${SCRIPTS}/config.ts`

const root = makeFolder()
const fixture = makeFixture(root)
const expected = new Expected('config')

/** The home folder and the session of the caller must not change a result. */
const home = `${root}/home`
const env = {
  SWARM_CONFIG: `${root}/notes/swarm.json`,
  HOME: home,
  CLAUDE_CONFIG_DIR: undefined,
  CLAUDE_CODE_SESSION_ID: undefined,
}

beforeAll(() => {
  mkdirSync(`${root}/home/.claude/projects/one/session-1`, { recursive: true })
  symlinkSync(root, `${root}/notes/link`)
  symlinkSync('loop-b', `${root}/notes/loop-a`)
  symlinkSync('loop-a', `${root}/notes/loop-b`)
})

afterAll(() => {
  removeFolder(root)
  expected.finish()
})

type Variables = Record<string, string | undefined>

/** Runs the script and compares all that it prints with the record. */
function check(name: string, args: string[], variables: Variables = {}): Ended {
  const now = runProgram([NEW, ...args], { ...env, ...variables })

  expected.check(name, {
    args,
    code: now.code,
    stdout: asLines(markPaths(now.stdout, root)),
    stderr: asLines(markPaths(now.stderr, root)),
  })
  return now
}

function checkFile(name: string, text: string, variables: Variables = {}): Ended {
  writeFileSync(env.SWARM_CONFIG, text)
  return check(name, ['check'], variables)
}

/** Name, place in the file, value, and the exit code of `check`. */
type Case = [string, string, unknown, number]

const CASES: Case[] = [
  ['no project', 'project', undefined, 2],
  ['no repos', 'repos', undefined, 2],
  ['empty repos', 'repos', {}, 2],
  ['title 0', 'title_max', 0, 2],
  ['a relative path', 'scopes', 'notes/scopes', 2],
  ['a folder of the root', 'scratch', '/scratch/', 2],
  ['an end slash', 'worktrees', `${root}/wt//`, 0],
  ['a home path', 'packages', '~/no-such-file.json', 1],
  ['an unknown user', 'packages', '~no-such-user/x/y', 2],
  ['a link above the clone', 'scratch', `${root}/notes/link`, 2],
  ['another case above the clone', 'scratch', root.toUpperCase(), 2],
  ['a circle of links', 'scratch', `${root}/notes/loop-a/x`, 0],
  ['other transcripts', 'transcripts', `${root}/session`, 1],
  ['the root as session', 'transcripts', '/subagents/workflows', 0],
  ['no clone', 'repos.api.clone', `${root}/none`, 1],
  ['repo fields', 'repos.api', { gh: 'a/b', clone: `${root}/api` }, 2],
  ['repo name', 'repos', { 'a b': fixture.repos.api }, 2],
  ['push word', 'repos.api.push', 'no', 2],
  ['merge word', 'repos.api.merge', 'yes', 2],
  ['checks as text', 'repos.api.min_checks', '2', 2],
  ['no ci', 'repos.api', { ...fixture.repos.api, min_checks: 0, no_ci: true }, 0],
  ['a pattern with an open bracket', 'title_re', '^(feat', 1],
  ['a pattern that is a number', 'hold_re', 5, 1],
  ['a password in the gates', 'repos.api.gates', ['a', 'x://u:p@h'], 1],
]

test('the files of the current folder do not change the script', () => {
  const folder = `${root}/checkout`
  mkdirSync(folder)
  writeFileSync(`${folder}/.env`, 'SWARM_CONFIG=/from/the/checkout\n')
  writeFileSync(`${folder}/bunfig.toml`, 'preload = ["./other.ts"]\n')
  writeFileSync(`${folder}/other.ts`, 'console.log("other code")\n')

  expect(runProgram([NEW, 'check'], { SWARM_CONFIG: undefined }, folder)).toEqual({
    code: 2,
    stdout: '',
    stderr: 'config: set SWARM_CONFIG to the path of swarm.json\n',
  })
})

describe('config.ts', () => {
  test.each(CASES)('%s', (name, place, value, code) => {
    const changedFixture: Fixture = changed(fixture, place, value)
    expect(checkFile(name, JSON.stringify(changedFixture)).code).toBe(code)
  })

  test.each([
    ['a comma at the end', '{\n  "a": 1,\n}'],
    ['a byte order mark', '\ufeff{}'],
  ])('a file with %s', (name, text) => {
    expect(checkFile(`a file with ${name}`, text).code).toBe(2)
  })

  test('the transcripts of a session', () => {
    const name = 'the transcripts of a session'
    const text = JSON.stringify(changed(fixture, 'transcripts', 'auto'))
    const claude = `${root}/home/.claude`

    expect(checkFile(name, text, {
      CLAUDE_CONFIG_DIR: claude,
      CLAUDE_CODE_SESSION_ID: 'session-1',
    }).code).toBe(0)
    expect(checkFile(name, text, {
      CLAUDE_CONFIG_DIR: undefined,
      CLAUDE_CODE_SESSION_ID: 'session-1',
      HOME: `${root}/home`,
    }).code).toBe(0)
    expect(checkFile(name, text, {
      CLAUDE_CONFIG_DIR: claude,
      CLAUDE_CODE_SESSION_ID: 'session-2',
    }).code).toBe(1)

    const none = checkFile(name, text, { CLAUDE_CODE_SESSION_ID: undefined })
    expect(none.code).toBe(1)
    expect(none.stdout).toContain('"transcripts": auto found no session')
  })

  test('no file, a folder and another command', () => {
    const name = 'no file, a folder and another command'
    expect(check(name, ['check'], { SWARM_CONFIG: `${root}/it's no file` }).code).toBe(2)
    expect(check(name, ['check'], { SWARM_CONFIG: root }).code).toBe(2)
    expect(check(name, ['other']).code).toBe(2)
  })
})
