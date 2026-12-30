/**
 * The world of the scenario: a bare origin, a clone, a configuration, packages
 * and a stand-in for gh, all below one temporary folder. The cases of the
 * scenario build on each other, so they share one world and run in order.
 */
import { expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import {
  appendFileSync,
  chmodSync,
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { dirname } from 'node:path'

import { chomp } from '../../lib/run.ts'
import {
  makeFixture,
  makeFolder,
  removeFolder,
  runProgram,
  SCRIPTS,
} from '../helpers.ts'

/** The exit code of a program, and stdout with stderr as one text. */
export interface Result {
  code: number | null
  output: string
}

/** Variables for one call. `undefined` removes a variable. */
export type Env = Record<string, string | undefined>

/** The fields of a pull request that a case can replace. */
export interface PullFields {
  labels?: object[]
  runs?: object[]
  check_runs?: object[]
  comments?: object[]
  statusCheckRollup?: object[]
}

/** The limit of one program. It is far above the longest one. */
const PROGRAM_MS = 120_000

/** The limit of one case, with the steps before it. */
const CASE_MS = 300_000

/** The first line of a stand-in that a test writes. */
export const BUN_LINE = '#!/usr/bin/env -S bun --no-env-file --config=/dev/null'

/** A body that the merge check accepts. */
export const SHAPE = 'Adds it.\n\n## Why\n\nA gap.\n\n## What\n\nA file.\n\n'
  + '## Verification\n\nRead.'

const PACKAGES = {
  A1: { slug: 'one', needs: [], owns: ['src/one/**'], hours: 2 },
  A2: { slug: 'two', needs: ['A1'], owns: ['src/two/**'], hours: 5 },
  A3: { slug: 'three', needs: [], owns: ['src/three/**'] },
  A4: { slug: 'four', needs: ['A2', 'USER:flip'], owns: ['src/one/a'] },
  A5: { slug: 'five', needs: ['A1'], owns: ['src/five.txt'] },
  P1: { slug: 'measure', needs: [], owns: ['none'], kind: 'solo' },
  A12: { slug: 'twelve', needs: [], owns: ['src/twelve/**'] },
}

export class World {
  /** The temporary folder. */
  readonly root = makeFolder()
  readonly notes = `${this.root}/notes`
  /** The clone of the repository `api`. */
  readonly clone = `${this.root}/api`
  /** The transcripts of the runs. */
  readonly runs = `${this.root}/session/subagents/workflows`
  /** The squash messages. */
  readonly messages = `${this.notes}/state/msgs/api`
  readonly gh = `${this.root}/bin/gh`
  readonly prs = `${this.root}/gh/prs.json`
  readonly env: Env = {
    FAKE_GH: `${this.root}/gh`,
    SWARM_CONFIG: `${this.notes}/swarm.json`,
    POLL_SECONDS: '1',
    GIT_CONFIG_GLOBAL: `${this.root}/gitconfig`,
    GIT_CONFIG_NOSYSTEM: '1',
    PATH: `${this.root}/bin:${process.env.PATH}`,
  }

  private readonly scripts: string
  /** The steps that the next case runs before its command. */
  private steps: (() => void)[] = []

  /** Builds the world. `scripts` is the folder with the scripts to test. */
  constructor(scripts = SCRIPTS) {
    this.scripts = scripts
    this.makeTools()
    this.makeConfig()
    this.makeRepo()
  }

  remove(): void {
    removeFolder(this.root)
  }

  private makeTools(): void {
    mkdirSync(`${this.root}/bin`)
    mkdirSync(`${this.root}/gh`)
    copyFileSync(`${import.meta.dir}/../fake-gh.ts`, this.gh)
    chmodSync(this.gh, 0o755)
    writeFileSync(this.prs, '{}')

    const key = `${this.root}/key`
    this.must(['ssh-keygen', '-q', '-t', 'ed25519', '-N', '', '-f', key])
    writeFileSync(
      `${this.root}/signers`,
      `tester@example.org ${readFileSync(`${key}.pub`, 'utf8')}`,
    )

    // Git must not start work in the background: the folder goes away.
    writeFileSync(`${this.root}/gitconfig`, `[user]
  name = Tester
  email = tester@example.org
  signingkey = ${key}
[init]
  defaultBranch = main
[gpg]
  format = ssh
[gpg "ssh"]
  allowedSignersFile = ${this.root}/signers
[commit]
  gpgsign = true
[maintenance]
  auto = false
[gc]
  auto = 0
`)
  }

  private makeConfig(): void {
    const config = makeFixture(this.root)
    // The fixture makes this folder, and the clone goes there.
    rmSync(this.clone, { recursive: true })
    mkdirSync(`${this.runs}/wf_one`)
    mkdirSync(`${this.runs}/wf_two`)
    writeFileSync(`${this.notes}/swarm.json`, JSON.stringify(config))

    const packages = Object.entries(PACKAGES)
      .map(([id, item]) => [id, { ...item, repo: 'api' }])
    writeFileSync(
      `${this.notes}/packages.json`,
      JSON.stringify(Object.fromEntries(packages)),
    )

    for (const id of Object.keys(PACKAGES)) {
      writeFileSync(`${this.notes}/scopes/${id}.txt`, 'scope')
    }
  }

  private makeRepo(): void {
    const origin = `${this.root}/gh/origin.git`
    this.must(['git', 'init', '-q', '--bare', origin])
    this.must(['git', 'clone', '-q', origin, this.clone])
    this.commit(this.clone, 'README.md', 'start', '(feat): start')
    writeFileSync(`${this.clone}/.gitignore`, 'target\nnotes.local\n')
    this.commit(this.clone, 'src/list.txt', 'one', '(feat): add the list')
    this.git(this.clone, 'push', '-q', 'origin', 'main')
  }

  /** Adds work that the next case does before its command. */
  step(work: () => void): void {
    this.steps.push(work)
  }

  /**
   * Registers one case. The command must end with the exit code, and a line
   * of its output must match the pattern.
   */
  check(
    name: string,
    code: number,
    pattern: RegExp | (() => RegExp),
    command: () => Result,
  ): void {
    const steps = this.steps
    this.steps = []

    test(name, () => {
      steps.forEach(work => work())
      const result = command()
      const expected = typeof pattern === 'function' ? pattern() : pattern
      // `^` and `$` stand for the ends of a line.
      const matches = new RegExp(expected.source, 'm').test(result.output)

      expect({ ...result, pattern: expected, matches })
        .toEqual({ ...result, code, pattern: expected, matches: true })
    }, CASE_MS)
  }

  /** Runs a script. */
  run(script: string, ...args: string[]): Result {
    return this.runWith({}, script, ...args)
  }

  /** Runs a script with other variables. */
  runWith(env: Env, script: string, ...args: string[]): Result {
    return this.program([`${this.scripts}/${script}`, ...args], env)
  }

  /** Runs `pr.ts facts` for the pull request 1. */
  facts(...options: string[]): Result {
    return this.run('pr.ts', 'facts', ...options, 'api', '1', 'one')
  }

  /** Runs a program. Both streams go to one file, so their order stays. */
  program(command: readonly string[], env: Env = {}): Result {
    const [program = '', ...args] = command
    const path = `${this.root}/output.txt`
    const file = openSync(path, 'w')
    const all = Object.entries({ ...process.env, ...this.env, ...env })

    try {
      const { status, error } = spawnSync(program, args, {
        env: Object.fromEntries(all.filter(([, value]) => value !== undefined)),
        stdio: ['ignore', file, file],
        timeout: PROGRAM_MS,
      })

      if (error) {
        throw error
      }

      return { code: status, output: chomp(readFileSync(path, 'utf8')) }
    } finally {
      closeSync(file)
    }
  }

  /** Runs a program that must end well, and returns its stdout. */
  must(command: readonly string[]): string {
    const { code, stdout, stderr } = runProgram(command, this.env)

    if (code !== 0) {
      throw new Error(`${command.join(' ')}: ${stdout}${stderr}`)
    }

    return chomp(stdout)
  }

  git(folder: string, ...args: string[]): string {
    return this.must(['git', '-C', folder, ...args])
  }

  /** Returns the worktree of a package. */
  tree(slug: string): string {
    return `${this.root}/wt/${slug}/api`
  }

  headOf(slug: string): string {
    return this.git(this.tree(slug), 'rev-parse', 'HEAD')
  }

  push(slug: string): void {
    this.git(this.tree(slug), 'push', '-q', 'origin', `HEAD:refs/heads/${slug}`)
  }

  /** Adds a line to a file and commits it. */
  commit(folder: string, file: string, text: string, message: string): void {
    mkdirSync(dirname(`${folder}/${file}`), { recursive: true })
    appendFileSync(`${folder}/${file}`, `${text}\n`)
    this.git(folder, 'add', '-A')
    this.git(folder, 'commit', '-qm', message)
  }

  /** Writes an open pull request and its squash message. */
  pr(
    number: number,
    slug: string,
    title: string,
    body: string,
    conclusion = 'SUCCESS',
    fields: PullFields = {},
  ): void {
    const pulls = JSON.parse(readFileSync(this.prs, 'utf8'))
    pulls[number] = {
      headRefName: slug,
      title,
      body,
      state: 'OPEN',
      statusCheckRollup: [
        { conclusion: 'SUCCESS', status: 'COMPLETED' },
        { conclusion, status: 'COMPLETED' },
      ],
      runs: [{
        id: 1,
        workflow_id: 1,
        event: 'pull_request',
        name: 'CI',
        status: 'completed',
        conclusion: conclusion.toLowerCase(),
      }],
      check_runs: [
        { status: 'completed', conclusion: 'success', id: 11, name: 'lint' },
        { status: 'completed', conclusion: 'failure', id: 20, name: 'unit' },
        { status: 'completed', conclusion: 'cancelled', id: 23, name: 'e2e' },
      ],
      ...fields,
    }
    writeFileSync(this.prs, JSON.stringify(pulls))

    mkdirSync(this.messages, { recursive: true })
    writeFileSync(
      `${this.messages}/${number}.body`,
      `One paragraph about ${slug}.\n`,
    )
  }

  /** Writes the pull request 1 with a good title and body. */
  goodPr(conclusion?: string, fields?: PullFields): void {
    this.pr(1, 'one', '(feat): add one', SHAPE, conclusion, fields)
  }

  /** Replaces one value of a JSON file. The place has dots. */
  put(file: string, place: string, value: unknown): void {
    const data = JSON.parse(readFileSync(file, 'utf8'))
    const parents = place.split('.')
    const last = parents.pop()!
    const inner = parents.reduce((item, key) => item[key], data)
    inner[last] = value
    writeFileSync(file, JSON.stringify(data))
  }

  /** Replaces one value of the configuration. */
  configure(place: string, value: unknown): void {
    this.put(`${this.notes}/swarm.json`, place, value)
  }

  /** Adds events to the journal of a run. */
  journal(run: string, ...events: object[]): void {
    const lines = events.map(event => `${JSON.stringify(event)}\n`)
    appendFileSync(`${this.runs}/${run}/journal.jsonl`, lines.join(''))
  }

  /** Writes the first line of a transcript: the brief of an agent. */
  brief(run: string, agent: string, words: string, slug: string): void {
    const event = {
      type: 'user',
      timestamp: new Date().toISOString(),
      message: { content: `${words} in ${this.tree(slug)}/` },
    }
    writeFileSync(this.transcript(run, agent), `${JSON.stringify(event)}\n`)
  }

  transcript(run: string, agent: string): string {
    return `${this.runs}/${run}/agent-${agent}.jsonl`
  }

  /** Makes each file of a run 31 minutes old. */
  age(run: string): void {
    const time = new Date(Date.now() - 31 * 60_000)

    for (const name of readdirSync(`${this.runs}/${run}`)) {
      utimesSync(`${this.runs}/${run}/${name}`, time, time)
    }
  }
}

/** The event of an agent that started. */
export function started(agentId: string, label: string): object {
  return { type: 'started', agentId, label }
}

/** The event of an agent that gave its result. */
export function ended(agentId: string): object {
  return { type: 'result', agentId }
}

/** Gives the text of a file, or exit code 1 when there is none. */
export function show(path: string): Result {
  return existsSync(path)
    ? { code: 0, output: readFileSync(path, 'utf8') }
    : { code: 1, output: `no file ${path}` }
}

/** Gives exit code 0 when a path exists, and 1 when it does not. */
export function exists(path: string): Result {
  return { code: existsSync(path) ? 0 : 1, output: '' }
}

/** Gives a value that the test read itself. */
export function value(output: string): Result {
  return { code: 0, output }
}

/** Sets the time of a file to now, and makes it when there is none. */
export function touch(path: string): void {
  appendFileSync(path, '')
  utimesSync(path, new Date(), new Date())
}
