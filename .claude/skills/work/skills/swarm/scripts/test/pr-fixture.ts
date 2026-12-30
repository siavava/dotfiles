/** A throwaway swarm with a repository, worktrees and a stand-in for gh. */
import {
  chmodSync,
  copyFileSync,
  cpSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'

import {
  makeFixture,
  makeFolder,
  removeFolder,
  runProgram,
  SCRIPTS,
  type Ended,
  type Fixture,
} from './helpers.ts'

export const SHAPE = 'Adds it.\n\n## Why\n\nA gap.\n\n## What\n\nA file.\n\n'
  + '## Verification\n\nRead.'

/** The pull requests of `prs.json`, by number. */
export type Pulls = Record<string, Record<string, any>>

/** What a script left behind. */
export interface Side extends Ended {
  /** The calls of gh, sorted, because some run at the same time. */
  calls: string[]
  /** The files below the notes, the scratch folder and the messages. */
  files: Record<string, string>
}

/** One swarm. Each run starts from a fresh copy at the same path. */
export class Swarm {
  private readonly root = makeFolder()
  private readonly base = `${this.root}/base`
  /** The folder where a script works. */
  readonly live = `${this.root}/live`
  readonly env: Record<string, string | undefined> = {
    FAKE_GH: `${this.live}/gh`,
    SWARM_CONFIG: `${this.live}/notes/swarm.json`,
    POLL_SECONDS: '1',
    GIT_CONFIG_GLOBAL: `${this.live}/gitconfig`,
    GIT_CONFIG_NOSYSTEM: '1',
    // With the same dates, equal work gives equal hashes in one run.
    GIT_AUTHOR_DATE: '2026-01-02T03:04:05Z',
    GIT_COMMITTER_DATE: '2026-01-02T03:04:05Z',
    LC_ALL: 'C',
    PATH: `${this.live}/bin:${process.env.PATH}`,
  }

  constructor() {
    mkdirSync(this.live)
    this.makeTools()
    this.makeRepository()
    this.makeNotes()
    this.makePulls()
    cpSync(this.live, this.base, { recursive: true, preserveTimestamps: true })
  }

  remove(): void {
    removeFolder(this.root)
  }

  /** Puts the first state back. */
  reset(): void {
    rmSync(this.live, { recursive: true, force: true })
    cpSync(this.base, this.live, { recursive: true, preserveTimestamps: true })
  }

  /** Runs a script and returns what it printed and wrote. */
  run(script: string, args: string[], env: Record<string, string> = {}): Side {
    const ended = runProgram([`${SCRIPTS}/${script}`, ...args], { ...this.env, ...env })
    return { ...ended, calls: this.calls(), files: this.files() }
  }

  /** Runs a program of the fixture, which must not fail. */
  do(...command: string[]): string {
    const { code, stdout, stderr } = runProgram(command, this.env)

    if (code !== 0) {
      throw new Error(`${command.join(' ')}: ${stderr}`)
    }

    return stdout.trim()
  }

  write(file: string, text: string): void {
    mkdirSync(dirname(`${this.live}/${file}`), { recursive: true })
    writeFileSync(`${this.live}/${file}`, text)
  }

  drop(file: string): void {
    rmSync(`${this.live}/${file}`, { recursive: true, force: true })
  }

  /** Writes a file below the squash messages of the repository. */
  message(name: string, text: string): void {
    this.write(`notes/state/msgs/api/${name}`, text)
  }

  /** Commits one file. More options go before `commit`. */
  commit(place: string, file: string, text: string, message: string, ...options: string[]): void {
    this.write(`${place}/${file}`, text)
    const folder = `${this.live}/${place}`
    this.do('git', '-C', folder, 'add', '-A')
    this.do('git', '-C', folder, ...options, 'commit', '-qm', message)
  }

  /** Pushes a worktree and gives its head to the pull request. */
  push(slug: string): void {
    const tree = `${this.live}/wt/${slug}/api`
    this.do('git', '-C', tree, 'push', '-q', 'origin', `HEAD:refs/heads/${slug}`)
    const head = this.do('git', '-C', tree, 'rev-parse', 'HEAD')

    this.pulls(pulls => {
      for (const pull of Object.values(pulls)) {
        pull.headRefOid = pull.headRefName === slug ? head : pull.headRefOid
      }
    })
  }

  head(slug: string): string {
    return this.do('git', '-C', `${this.live}/wt/${slug}/api`, 'rev-parse', 'HEAD')
  }

  /** Changes the pull requests. */
  pulls(change: (pulls: Pulls) => void): void {
    const path = `${this.live}/gh/prs.json`
    const pulls: Pulls = Object.fromEntries(
      JSON.parse(readFileSync(path, 'utf8')).map((pull: any) => [pull.number, pull]),
    )
    change(pulls)
    writeFileSync(path, JSON.stringify(Object.values(pulls)))
  }

  /** Changes the configuration. */
  config(change: (config: Fixture) => void): void {
    const path = `${this.live}/notes/swarm.json`
    const config = JSON.parse(readFileSync(path, 'utf8'))
    change(config)
    // A script that runs must not read half of the file.
    writeFileSync(`${this.live}/new.json`, JSON.stringify(config))
    renameSync(`${this.live}/new.json`, path)
  }

  /** Returns the calls of gh, sorted. */
  calls(): string[] {
    try {
      return readFileSync(`${this.live}/gh/calls`, 'utf8').split('\n').sort()
    } catch {
      return []
    }
  }

  /** Returns the files below the notes, the scratch folder and the worktrees. */
  files(): Record<string, string> {
    const files: Record<string, string> = {}

    for (const top of ['notes', 'scratch', 'wt', 'session']) {
      const names = readdirSync(`${this.live}/${top}`, { recursive: true, withFileTypes: true })

      for (const entry of names) {
        const path = join(entry.parentPath, entry.name)
        files[path] = entry.isFile() ? readFileSync(path, 'utf8') : ''
      }
    }

    return files
  }

  private makeTools(): void {
    this.write('scratch/.keep', '')
    mkdirSync(`${this.live}/bin`)
    copyFileSync(`${import.meta.dir}/pr-fake-gh.ts`, `${this.live}/bin/gh`)
    chmodSync(`${this.live}/bin/gh`, 0o755)

    const key = `${this.live}/key`
    this.do('ssh-keygen', '-q', '-t', 'ed25519', '-N', '', '-f', key)
    this.write('signers', `tester@example.org ${readFileSync(`${key}.pub`, 'utf8')}`)

    for (const [name, value] of [
      ['user.name', 'Tester'],
      ['user.email', 'tester@example.org'],
      ['init.defaultBranch', 'main'],
      ['init.templateDir', ''],
      ['gpg.format', 'ssh'],
      ['user.signingkey', key],
      ['gpg.ssh.allowedSignersFile', `${this.live}/signers`],
      ['commit.gpgsign', 'true'],
    ] as const) {
      this.do('git', 'config', '--global', name, value)
    }
  }

  private makeNotes(): void {
    const packages: Record<string, any> = {
      A1: { slug: 'one', needs: [], owns: ['src/one/**'] },
      A2: { slug: 'two', needs: [], owns: ['src/two/**'] },
      A5: { slug: 'five', needs: ['A1'], owns: ['src/five.txt'] },
    }

    for (const [name, item] of Object.entries(packages)) {
      item.repo = 'api'
      this.write(`notes/scopes/${name}.txt`, 'scope')
    }

    this.write('notes/packages.json', JSON.stringify(packages))

    // An agent of a run that nobody recorded works in "two".
    const run = 'session/subagents/workflows/wf_one'
    this.write(
      `${run}/journal.jsonl`,
      `${JSON.stringify({ type: 'started', agentId: 'b', label: 'build A2' })}\n`,
    )
    this.write(`${run}/agent-b.jsonl`, `${JSON.stringify({
      type: 'user',
      timestamp: new Date().toISOString(),
      message: { content: `Build two in ${this.live}/wt/two/api/` },
    })}\n`)
  }

  private makeRepository(): void {
    const fixture = makeFixture(this.live)
    this.write('notes/swarm.json', JSON.stringify(fixture))
    this.drop('api')

    const origin = `${this.live}/gh/origin.git`
    this.do('git', 'init', '-q', '--bare', origin)
    this.do('git', 'clone', '-q', origin, `${this.live}/api`)
    this.commit('api', 'README.md', 'start\n', '(feat): start')
    this.commit('api', 'src/list.txt', 'one\n', '(feat): add the list')
    this.do('git', '-C', `${this.live}/api`, 'push', '-q', 'origin', 'main')
  }

  /** Makes a worktree with one commit, and its pull request. */
  private makePulls(): void {
    writeFileSync(`${this.live}/gh/prs.json`, '[]')

    for (const [number, slug, below] of [
      ['1', 'one', 'main'],
      ['2', 'two', 'main'],
      ['5', 'five', 'one'],
    ] as const) {
      const tree = `${this.live}/wt/${slug}/api`
      this.do('git', '-C', `${this.live}/api`, 'worktree', 'add', '-q', '-b', slug, tree, below)
      this.commit(`wt/${slug}/api`, `src/${slug}/a.txt`, `${slug}\n`, `(feat): add ${slug}`)
      this.pulls(pulls => {
        pulls[number] = pullRequest(Number(number), slug)
      })
      this.push(slug)
      this.message(`${number}.body`, `One paragraph about ${slug}.\n`)
    }
  }
}

function pullRequest(number: number, slug: string): Record<string, any> {
  const ended = { status: 'completed', conclusion: 'success' }

  return {
    number,
    headRefName: slug,
    headRefOid: '',
    baseRefName: 'main',
    title: `(feat): add ${slug}`,
    body: SHAPE,
    state: 'OPEN',
    labels: [],
    isDraft: false,
    mergeable: 'MERGEABLE',
    mergeStateStatus: 'CLEAN',
    statusCheckRollup: [{ conclusion: 'SUCCESS' }, { state: 'SUCCESS' }],
    runs: [{ ...ended, id: 1, workflow_id: 1, event: 'pull_request', name: 'CI' }],
    check_runs: [{ ...ended, id: 11, name: 'lint' }],
    comments: [],
  }
}
