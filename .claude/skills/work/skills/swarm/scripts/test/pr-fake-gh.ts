#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * A stand-in for gh that can also fail. It answers from `$FAKE_GH/prs.json` and
 * adds each call to `$FAKE_GH/calls`. A list of the API with more than one item
 * comes in two pages. A call that holds a text of `$FAKE_GH/broken`, one on
 * each line, ends with an error.
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs'

const root = process.env.FAKE_GH!
const args = process.argv.slice(2)

/** Prints the pages as gh does: with nothing between them. */
function answer(...pages: unknown[]): void {
  process.stdout.write(pages.map(page => JSON.stringify(page)).join(''))
}

/** Returns a list in two pages when it has more than one item. */
function paged(items: unknown[]): unknown[][] {
  return items.length > 1 ? [items.slice(0, 1), items.slice(1)] : [items]
}

function answerApi(path: string, prs: any[]): void {
  const [place = '', query = ''] = path.split('?')
  const byHead = (head?: string) => prs.find(pr => pr.headRefOid === head)
  const checks = /\/commits\/(\w+)\/check-runs$/.exec(place)
  const comments = /\/issues\/(\d+)\/comments$/.exec(place)
  const job = /\/actions\/jobs\/(\d+)$/.exec(place)

  if (place === 'user') {
    answer({ login: 'tester' })
  } else if (checks) {
    answer(...paged(byHead(checks[1]).check_runs).map(page => ({ check_runs: page })))
  } else if (place.endsWith('/actions/runs')) {
    answer({ workflow_runs: byHead(/head_sha=(\w+)/.exec(query)?.[1]).runs })
  } else if (comments) {
    answer(...paged(prs.find(pr => String(pr.number) === comments[1]).comments))
  } else if (job) {
    answer({ steps: Array(Number(job[1]) % 10).fill({}) })
  } else {
    process.exitCode = 9
  }
}

function main(): void {
  const call = args.join(' ')
  // The order of the fields has no effect on the answer.
  const fields = call.replace(/(?<=--json )\S+/, list => list.split(',').sort().join())
  appendFileSync(`${root}/calls`, `${fields}\n`)

  const broken = existsSync(`${root}/broken`)
    ? readFileSync(`${root}/broken`, 'utf8').split('\n').filter(Boolean)
    : []

  if (broken.some(text => call.includes(text))) {
    process.stderr.write('HTTP 502: broken\n')
    process.exitCode = 1
    return
  }

  const prs: any[] = JSON.parse(readFileSync(`${root}/prs.json`, 'utf8'))

  if (call.startsWith('pr view ')) {
    answer(prs.find(pr => String(pr.number) === args[2]))
  } else if (call.startsWith('pr list ')) {
    // gh lists 30 pull requests when the call has no limit.
    const limit = Number(/--limit (\d+)/.exec(call)?.[1] ?? 30)
    answer(prs.filter(pr => pr.state === 'OPEN').slice(0, limit))
  } else {
    answerApi(args[1]!, prs)
  }
}

main()
