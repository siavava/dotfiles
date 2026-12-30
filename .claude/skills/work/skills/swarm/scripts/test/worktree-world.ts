/**
 * A throwaway swarm for the tests of worktree, join and land: a bare origin, a
 * clone, worktrees, signed commits, transcripts and a stand-in for gh. Each
 * test starts from a fresh copy at the same path.
 */
import { expect } from 'bun:test'
import { spawnSync } from 'node:child_process'
import {
  appendFileSync,
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  renameSync,
  writeFileSync,
} from 'node:fs'
import { dirname } from 'node:path'

import { chomp } from '../lib/run.ts'
import {
  makeFolder,
  makeFixture,
  removeFolder,
  runProgram,
  SCRIPTS,
  type Ended,
  type Fixture,
} from './helpers.ts'

/** What a test can change for one call. */
export interface CallOptions {
  env?: Record<string, string>
  cwd?: string
  /** Compares the lines without their order, for work that runs side by side. */
  anyOrder?: boolean
}

/** The result of a script, and all that it left, as one text. */
export interface Compared extends Ended {
  state: string
}

/** The body that the merge check accepts. */
export const BODY = 'Adds it.\n\n## Why\n\nA gap.\n\n## What\n\nA file.\n\n'
  + '## Verification\n\nRead.'

const PACKAGES = {
  A1: { slug: 'one', needs: [], owns: ['src/one/**'], hours: 2 },
  A2: { slug: 'two', needs: ['A1'], owns: ['src/two/**'], hours: 5 },
  A3: { slug: 'three', needs: [], owns: ['src/three/**'] },
  A5: { slug: 'five', needs: ['A1'], owns: ['src/five.txt'] },
  P1: { slug: 'measure', needs: [], owns: ['none'], kind: 'solo' },
}

export class World {
  private readonly top = makeFolder()
  private readonly start = `${this.top}/start`
  /** The mark of each commit that `history` checked. */
  private readonly signatures = new Map<string, string>()
  /** The folder of the swarm. */
  readonly root = `${this.top}/live`
  readonly env: Record<string, string> = {
    FAKE_GH: `${this.root}/gh`,
    SWARM_CONFIG: `${this.root}/notes/swarm.json`,
    GIT_CONFIG_GLOBAL: `${this.root}/gitconfig`,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_DATE: '2030-01-02T03:04:05Z',
    GIT_COMMITTER_DATE: '2030-01-02T03:04:05Z',
    LC_ALL: 'C',
    PATH: `${this.root}/bin:${process.env.PATH}`,
  }

  constructor() {
    this.makeTools()
    this.makeRepos()
    this.makeConfig()
    this.copy(this.root, this.start)
  }

  /** Removes all that the tests made. */
  remove(): void {
    this.clean(this.top)
  }

  /** Removes a folder of the tests, also with parts that are not writable. */
  private clean(folder: string): void {
    spawnSync('/bin/chmod', ['-RP', 'u+rwx', folder], { stdio: 'ignore' })
    removeFolder(folder)
  }

  /** Puts the swarm back to its start. */
  reset(): void {
    this.copy(this.start, this.root)
  }

  private copy(from: string, to: string): void {
    this.clean(to)
    const { status } = spawnSync('/bin/cp', ['-Rpc', from, to])
    expect(status).toBe(0)
  }

  private makeTools(): void {
    mkdirSync(`${this.root}/bin`, { recursive: true })
    mkdirSync(`${this.root}/gh`)
    copyFileSync(`${import.meta.dir}/fake-gh.ts`, `${this.root}/bin/gh`)
    chmodSync(`${this.root}/bin/gh`, 0o755)
    writeFileSync(`${this.root}/gh/prs.json`, '{}')

    const key = `${this.root}/key`
    this.must(['ssh-keygen', '-q', '-t', 'ed25519', '-N', '', '-f', key])
    writeFileSync(
      `${this.root}/signers`,
      `tester@example.org ${readFileSync(`${key}.pub`, 'utf8')}`,
    )
    writeFileSync(this.env.GIT_CONFIG_GLOBAL!, `[user]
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

  private makeRepos(): void {
    for (const [name, bare] of [['api', 'origin'], ['web', 'web']] as const) {
      const origin = `${this.root}/gh/${bare}.git`
      this.must(['git', 'init', '-q', '--bare', origin])
      this.must(['git', 'clone', '-q', origin, `${this.root}/${name}`])
      this.commit(`${this.root}/${name}`, 'README.md', 'start', '(feat): start')
      writeFileSync(`${this.root}/${name}/.gitignore`, 'target\nnotes.local\n')
      this.commit(`${this.root}/${name}`, 'src/list.txt', 'one', '(feat): add the list')
      this.git(`${this.root}/${name}`, 'push', '-q', 'origin', 'main')
    }
  }

  private makeConfig(): void {
    // makeFixture makes `api/.git`, which exists here.
    const fixture = makeFixture(this.root)
    fixture.repos.web = { ...fixture.repos.api, gh: 'example-org/web', clone: `${this.root}/web` }
    this.write('notes/swarm.json', JSON.stringify(fixture))
    this.write('notes/packages.json', JSON.stringify(Object.fromEntries(
      Object.entries(PACKAGES).map(([id, item]) => [id, { ...item, repo: 'api' }]),
    )))
    Object.keys(PACKAGES).forEach(id => this.write(`notes/scopes/${id}.txt`, 'scope'))
  }

  /** Runs a program that must end well, and returns what it prints. */
  must(command: readonly string[], cwd?: string): string {
    const { code, stdout, stderr } = runProgram(command, this.env, cwd)

    if (code !== 0) {
      throw new Error(`${command.join(' ')}: ${stdout}${stderr}`)
    }

    return chomp(stdout)
  }

  git(folder: string, ...args: string[]): string {
    return this.must(['git', '-C', folder, ...args])
  }

  /** Writes a file below the swarm. */
  write(path: string, text: string): void {
    mkdirSync(dirname(`${this.root}/${path}`), { recursive: true })
    writeFileSync(`${this.root}/${path}`, text)
  }

  read(path: string): string {
    return readFileSync(`${this.root}/${path}`, 'utf8')
  }

  has(path: string): boolean {
    return existsSync(`${this.root}/${path}`)
  }

  tree(slug: string): string {
    return `${this.root}/wt/${slug}/api`
  }

  /** Adds a line to a file and commits it. */
  commit(folder: string, file: string, text: string, message: string): string {
    mkdirSync(dirname(`${folder}/${file}`), { recursive: true })
    appendFileSync(`${folder}/${file}`, `${text}\n`)
    this.git(folder, 'add', '-A')
    this.git(folder, 'commit', '-qm', message)
    return this.git(folder, 'rev-parse', 'HEAD')
  }

  /** Makes a worktree with one commit, pushes it, and returns its head. */
  branch(slug: string, file = `src/${slug}/a.txt`, start = 'origin/main'): string {
    const tree = this.tree(slug)
    mkdirSync(dirname(tree), { recursive: true })
    this.git(
      `${this.root}/api`,
      'worktree',
      'add',
      '-q',
      '--no-track',
      '-b',
      slug,
      tree,
      start,
    )
    const head = this.commit(tree, file, slug, `(feat): add ${slug}`)
    this.push(slug)
    return head
  }

  push(slug: string): void {
    this.git(this.tree(slug), 'push', '-q', 'origin', `HEAD:refs/heads/${slug}`)
  }

  /** Changes the configuration. */
  configure(change: (config: Fixture) => void): void {
    const config = JSON.parse(this.read('notes/swarm.json'))
    change(config)
    this.write('notes/swarm.json', JSON.stringify(config))
  }

  /** Opens a pull request in the stand-in for GitHub. */
  pullRequest(id: number, slug: string, fields: Fixture = {}): void {
    const prs = JSON.parse(this.read('gh/prs.json'))
    prs[id] = {
      headRefName: slug,
      title: `(feat): add ${slug}`,
      body: BODY,
      state: 'OPEN',
      statusCheckRollup: Array(2).fill({ conclusion: 'SUCCESS', status: 'COMPLETED' }),
      runs: [{
        id: 1,
        workflow_id: 1,
        event: 'pull_request',
        name: 'CI',
        status: 'completed',
        conclusion: 'success',
      }],
      check_runs: [],
      ...fields,
    }
    this.write('gh/prs.json', JSON.stringify(prs))
    this.write(`notes/state/msgs/api/${id}.body`, `One paragraph about ${slug}.\n`)
  }

  /** Squashes a pull request on main, as land does. Returns the new commit. */
  squash(id: number, slug: string, head: string): string {
    this.must([
      'gh',
      'pr',
      'merge',
      String(id),
      '--match-head-commit',
      head,
      '--subject',
      `(feat): add ${slug} (#${id})`,
      '--body-file',
      `${this.root}/notes/state/msgs/api/${id}.body`,
    ])
    return this.must(['git', '-C', `${this.root}/gh/origin.git`, 'rev-parse', 'main'])
  }

  /** Adds an agent that works in a worktree. */
  agent(slug: string): void {
    const run = 'session/subagents/workflows/wf_one'
    this.write(`${run}/journal.jsonl`, `${JSON.stringify({
      type: 'started',
      agentId: 'a',
      label: `build ${slug}`,
    })}\n`)
    this.write(`${run}/agent-a.jsonl`, `${JSON.stringify({
      type: 'user',
      timestamp: new Date().toISOString(),
      message: { content: `Build in ${this.tree(slug)}/` },
    })}\n`)
  }

  /** Puts a program before the others on the PATH. */
  program(name: string, text: string): void {
    this.write(`bin/${name}`, text)
    chmodSync(`${this.root}/bin/${name}`, 0o755)
  }

  /** Lists each file outside of the git folders, with its text. */
  private files(folder: string): [string, string][] {
    return readdirSync(folder).sort().flatMap((name): [string, string][] => {
      const path = `${folder}/${name}`
      const info = lstatSync(path)

      if (info.isSymbolicLink()) {
        return [[path, `-> ${readlinkSync(path)}`]]
      }

      if (info.isDirectory()) {
        return /\.git$/.test(name) ? [] : [[`${path}/`, ''], ...this.files(path)]
      }

      return [[path, readFileSync(path, 'utf8')]]
    })
  }

  /**
   * Returns the last commits with the mark of their signature. The check of a
   * signature is slow, so each commit has only one. A tree that git does not
   * know has none.
   */
  private history(tree: string): string {
    const log = ['git', '-C', tree, 'log', '--format=%H%x09%P%x09%s', '-20']
    const rows = runProgram(log, this.env).stdout
      .split('\n')
      .filter(Boolean)
      .map(row => row.split('\t'))
    const unknown = rows
      .map(([hash = '']) => hash)
      .filter(hash => !this.signatures.has(hash))

    if (unknown.length > 0) {
      const marks = this.git(tree, 'log', '--no-walk', '--format=%H %G?', ...unknown)

      for (const row of marks.split('\n')) {
        const [hash = '', mark = ''] = row.split(' ')
        this.signatures.set(hash, mark)
      }
    }

    return rows
      .map(([hash = '', parents, subject]) =>
        `${hash} ${parents} ${this.signatures.get(hash)} ${subject}\n`)
      .join('')
  }

  /** Returns the refs, the worktrees and the state of each checkout. */
  private repos(): [string, string][] {
    const ask = (folder: string, ...args: string[]): [string, string] =>
      [`git -C ${folder} ${args[0]}`, runProgram(['git', '-C', folder, ...args], this.env).stdout]

    const folders = ['api', 'web', 'gh/origin.git'].map(name => `${this.root}/${name}`)
    const trees = readdirSync(`${this.root}/wt`)
      .map(slug => this.tree(slug))
      .filter(tree => existsSync(`${tree}/.git`))

    return [
      ...folders.flatMap(folder => [
        ask(folder, 'for-each-ref'),
        ask(folder, 'worktree', 'list', '--porcelain'),
      ]),
      ...[`${this.root}/api`, ...trees].flatMap(tree => [
        ask(tree, 'status', '--porcelain', '--branch'),
        [`git -C ${tree} log`, this.history(tree)] as [string, string],
        ask(tree, 'config', '--list', '--worktree'),
      ]),
    ]
  }

  /** Returns the text of each file and what git tells, by name. */
  entries(): Record<string, string> {
    return Object.fromEntries([...this.files(this.root), ...this.repos()])
  }

  /** Runs one script on the swarm as it is now. */
  call(
    script: string,
    args: readonly string[],
    env: CallOptions['env'] = {},
    cwd = this.root,
  ): Ended {
    return runProgram([`${SCRIPTS}/${script}`, ...args], { ...this.env, ...env }, cwd)
  }

  /** Moves a file or a folder inside the swarm. */
  move(from: string, to: string): void {
    renameSync(`${this.root}/${from}`, `${this.root}/${to}`)
  }
}
