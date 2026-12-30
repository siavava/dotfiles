#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * A stand-in for gh that keeps pull requests. `installGh` copies it to a file
 * with the name `gh` on PATH. It never uses the network. The files in the
 * folder $FAKE_GH:
 *
 * - `prs.json`: the pull requests, by number. An open one without `headRefOid`
 *   has the live head of its branch
 * - `origin.git`: the bare repository, where a squash merge goes
 * - `calls`: each call, with the fields of `--json` in order of the alphabet
 * - `broken`: texts, one on each line. A call that holds one ends with an error
 *
 * A list of the API with more than one item comes in two pages. A call that it
 * does not know ends with exit code 9.
 */
import { spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'

/** A pull request in `prs.json`, with the fields that this file reads. */
interface Pull {
  number: number
  headRefName: string
  headRefOid?: string
  state: string
  mergeCommit: { oid: string } | null
  check_runs: unknown[]
  runs: unknown[]
  comments?: unknown[]
}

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

/** Returns the value of an option, or its default. */
function option(name: string, normal?: string): string {
  const value = args.includes(name) ? args[args.indexOf(name) + 1] : normal

  if (value === undefined) {
    throw new Error(`the call has no ${name}`)
  }

  return value
}

/** Prints the pages as gh does: with nothing between them. */
function answer(...pages: unknown[]): void {
  process.stdout.write(pages.map(page => JSON.stringify(page)).join(''))
}

/** Returns a list in two pages when it has more than one item. */
function paged(items: unknown[]): unknown[][] {
  return items.length > 1 ? [items.slice(0, 1), items.slice(1)] : [items]
}

function unknownCall(): void {
  process.exitCode = 9
}

function readStore(): Record<string, Partial<Pull>> {
  return JSON.parse(readFileSync(store, 'utf8'))
}

/** Returns the pull requests, with the fields that `prs.json` leaves out. */
function load(): Pull[] {
  return Object.entries(readStore()).map(([number, fields]) => {
    const pull = { ...DEFAULTS, ...fields, number: Number(number) } as Pull

    if (pull.state === 'OPEN') {
      pull.headRefOid ??= git('rev-parse', pull.headRefName)
    }

    return pull
  })
}

function pullWith(pulls: Pull[], field: 'number' | 'headRefOid', value?: string): Pull {
  const pull = pulls.find(item => String(item[field]) === value)

  if (!pull) {
    throw new Error(`no pull request with ${field} ${value}`)
  }

  return pull
}

/** Squashes one pull request on main. */
function merge(pull: Pull): void {
  const head = option('--match-head-commit')

  if (head !== pull.headRefOid) {
    throw new Error('head moved')
  }

  const body = readFileSync(option('--body-file'), 'utf8')
  const message = `${option('--subject')}\n\n${body}`
  const tree = git('merge-tree', '--write-tree', 'main', head)
  const commit = git('commit-tree', tree, '-p', 'main', '-m', message)
  git('update-ref', 'refs/heads/main', commit)

  const pulls = readStore()
  pulls[pull.number] = {
    ...pulls[pull.number],
    ...pull,
    state: 'MERGED',
    mergeCommit: { oid: commit },
  }
  writeFileSync(store, JSON.stringify(pulls))
}

/** Answers the API paths that the scripts read. */
function answerApi(pulls: Pull[], call: string): void {
  const [path = '', query = ''] = call.split('?')
  const checks = /\/commits\/(\w+)\/check-runs$/.exec(path)
  const comments = /\/issues\/(\d+)\/comments$/.exec(path)
  const job = /\/actions\/jobs\/(\d+)$/.exec(path)

  if (path === 'user') {
    answer({ login: 'tester' })
  } else if (checks) {
    const { check_runs } = pullWith(pulls, 'headRefOid', checks[1])
    answer(...paged(check_runs).map(page => ({ check_runs: page })))
  } else if (path.endsWith('/actions/runs')) {
    const head = /head_sha=(\w+)/.exec(query)?.[1]
    answer({ workflow_runs: pullWith(pulls, 'headRefOid', head).runs })
  } else if (comments) {
    answer(...paged(pullWith(pulls, 'number', comments[1]).comments ?? []))
  } else if (job) {
    // The last digit of the id is the number of steps.
    answer({ steps: Array(Number(job[1]) % 10).fill({}) })
  } else {
    unknownCall()
  }
}

/** Writes the call down. Returns true when it must fail. */
function isBroken(): boolean {
  const call = args.join(' ')
  const sorted = call.replace(
    /(?<=--json )\S+/,
    fields => fields.split(',').sort().join(),
  )
  appendFileSync(`${root}/calls`, `${sorted}\n`)

  const broken = existsSync(`${root}/broken`)
    ? readFileSync(`${root}/broken`, 'utf8').split('\n').filter(Boolean)
    : []

  return broken.some(text => call.includes(text))
}

/** Answers one call. */
function main(): void {
  if (isBroken()) {
    process.stderr.write('HTTP 502: broken\n')
    process.exitCode = 1
    return
  }

  const pulls = load()
  const command = args.slice(0, 2).join(' ')

  if (command === 'pr view') {
    answer(pullWith(pulls, 'number', args[2]))
  } else if (command === 'pr list') {
    const state = option('--state', 'open').toUpperCase()
    // gh lists 30 pull requests when the call has no limit.
    const limit = Number(option('--limit', '30'))
    answer(pulls.filter(pull => pull.state === state).slice(0, limit))
  } else if (command === 'pr merge') {
    merge(pullWith(pulls, 'number', args[2]))
  } else if (args[0] === 'api') {
    answerApi(pulls, args[1] ?? '')
  } else {
    unknownCall()
  }
}

if (import.meta.main) {
  main()
}
