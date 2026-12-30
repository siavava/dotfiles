#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * A stand-in for gh. A test copies it to a file with the name `gh` in a folder
 * on PATH. It answers from `$FAKE_GH/prs.json` and does a squash merge in the
 * bare repository `$FAKE_GH/origin.git`. It adds each call to
 * `$FAKE_GH/calls`. It never uses the network. A call that it does not know
 * ends with exit code 9.
 */
import { spawnSync } from 'node:child_process'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'

/** A pull request in `prs.json`, with the fields that this file reads. */
interface Pull {
  headRefName: string
  headRefOid: string
  state: string
  mergeCommit: { oid: string } | null
  check_runs: unknown[]
  runs: unknown[]
  comments?: unknown[]
}

type Pulls = Record<string, Pull>

/** The fields that GitHub always gives. `prs.json` can replace each one. */
const DEFAULTS = {
  mergeable: 'MERGEABLE',
  mergeStateStatus: 'CLEAN',
  baseRefName: 'main',
  labels: [],
  isDraft: false,
  mergeCommit: null,
}

const root = process.env.FAKE_GH
const store = `${root}/prs.json`
const args = process.argv.slice(2)

/** Runs git in the bare repository and returns its output. */
function git(...command: string[]): string {
  const { status, stdout, stderr } = spawnSync(
    'git',
    ['-C', `${root}/origin.git`, ...command],
    { encoding: 'utf8' },
  )

  if (status !== 0) {
    throw new Error(`git ${command.join(' ')}: ${stderr}`)
  }

  return stdout.trim()
}

/** Returns the value of an option. */
function option(name: string): string {
  const value = args.includes(name) ? args[args.indexOf(name) + 1] : undefined

  if (value === undefined) {
    throw new Error(`the call has no ${name}`)
  }

  return value
}

function answer(value: unknown): void {
  process.stdout.write(`${JSON.stringify(value)}\n`)
}

function unknownCall(): void {
  process.exitCode = 9
}

/** Returns the pull requests, with the live head of each open one. */
function load(): Pulls {
  const pulls: Pulls = JSON.parse(readFileSync(store, 'utf8'))

  for (const [number, pull] of Object.entries(pulls)) {
    Object.assign(pull, { ...DEFAULTS, ...pull, number: Number(number) })

    if (pull.state === 'OPEN') {
      pull.headRefOid = git('rev-parse', pull.headRefName)
    }
  }

  return pulls
}

function pullOf(pulls: Pulls, number: string | undefined): Pull {
  const pull = pulls[number ?? '']

  if (!pull) {
    throw new Error(`no pull request ${number}`)
  }

  return pull
}

function pullAt(pulls: Pulls, head: string | undefined): Pull {
  const pull = Object.values(pulls).find(item => item.headRefOid === head)

  if (!pull) {
    throw new Error(`no pull request at ${head}`)
  }

  return pull
}

/** Squashes one pull request on main. */
function merge(pulls: Pulls, number: string | undefined): void {
  const pull = pullOf(pulls, number)

  if (option('--match-head-commit') !== pull.headRefOid) {
    throw new Error('head moved')
  }

  const body = readFileSync(option('--body-file'), 'utf8')
  const message = `${option('--subject')}\n\n${body}`
  const tree = git('merge-tree', '--write-tree', 'main', pull.headRefOid)
  const commit = git('commit-tree', tree, '-p', 'main', '-m', message)
  git('update-ref', 'refs/heads/main', commit)

  pull.state = 'MERGED'
  pull.mergeCommit = { oid: commit }
  writeFileSync(store, JSON.stringify(pulls))
}

/** Answers the API paths that the scripts read. */
function answerApi(pulls: Pulls, call: string): void {
  const [path = '', query = ''] = call.split('?')
  const checks = /\/commits\/(\w+)\/check-runs$/.exec(path)
  const comments = /\/issues\/(\d+)\/comments$/.exec(path)
  const job = /\/actions\/jobs\/(\d+)$/.exec(path)

  if (path === 'user') {
    answer({ login: 'tester' })
  } else if (checks) {
    answer({ check_runs: pullAt(pulls, checks[1]).check_runs })
  } else if (path.endsWith('/actions/runs')) {
    const head = /head_sha=(\w+)/.exec(query)?.[1]
    answer({ workflow_runs: pullAt(pulls, head).runs })
  } else if (comments) {
    answer(pullOf(pulls, comments[1]).comments ?? [])
  } else if (job) {
    // The last digit of the id is the number of steps.
    answer({ steps: Array(Number(job[1]) % 10).fill({}) })
  } else {
    unknownCall()
  }
}

/** Answers one call. */
function main(): void {
  appendFileSync(`${root}/calls`, `${args.slice(0, 3).join(' ')}\n`)

  const pulls = load()
  const command = args.slice(0, 2).join(' ')

  if (command === 'pr view') {
    answer(pullOf(pulls, args[2]))
  } else if (command === 'pr list') {
    const state = option('--state').toUpperCase()
    answer(Object.values(pulls).filter(pull => pull.state === state))
  } else if (command === 'pr merge') {
    merge(pulls, args[2])
  } else if (args[0] === 'api') {
    answerApi(pulls, args[1] ?? '')
  } else {
    unknownCall()
  }
}

main()
