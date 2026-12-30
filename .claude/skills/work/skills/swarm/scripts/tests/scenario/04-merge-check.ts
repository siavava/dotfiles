/** `pr.ts` and the refusals of `land.ts`: faults that stop a merge. */
import { chmodSync, renameSync, rmSync, writeFileSync } from 'node:fs'

import { BUN_LINE } from '@skills/common/testing'

import { SHAPE, show, value, type World } from './world.ts'

/** Texts that ask to wait, for the first paragraph of a body. */
const WAITS = [
  'Do **not** merge this yet.',
  'Don’t merge this.',
  'Merge it with the umbrella push.',
  'This must wait for #12.',
  'Hold until the user agrees.',
  'Blocked by #4',
]

/** A body with a text lower down that can be a request to wait. */
export const ROWS = `${SHAPE}\n\nConflicting rows cannot be merged by the old code.`

/** Returns the command that asks one time which pull requests are ready. */
function watchOnce(world: World) {
  return () => world.run('pr.ts', 'watch', '0')
}

/** Returns a command that lands the pull request 1 at its head. */
function landOne(world: World) {
  return () =>
    world.run('land.ts', 'api', '1', 'one', world.headOf('one'), 'note')
}

/** The branch has an authored commit and one of a tool. */
function pushOne(world: World): void {
  const tree = world.tree('one')
  world.commit(tree, 'src/one/a.txt', 'a', '(feat): add one')
  writeFileSync(`${tree}/src/one/made.lock`, '1\n')
  world.git(tree, 'add', '-A')
  world.git(
    tree,
    '-c',
    'user.name=tool',
    '-c',
    'user.email=tool@example.org',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-qm',
    '(chore): refresh the lock file',
  )
  world.push('one')
}

function waitCases(world: World): void {
  const title = '(feat): add one'
  world.step(() => pushOne(world))

  for (const text of WAITS) {
    world.step(() => world.pr(1, 'one', title, `${text}\n\n${SHAPE}`))
    world.check(`hold: ${text}`, 1, /body asks to wait/, () => world.facts())
  }

  world.check('hold-lands-not', 1, /STOP/, landOne(world))
  world.check(
    'hold-watch',
    1,
    /api#1 one: asks to wait: Blocked by/,
    watchOnce(world),
  )

  world.step(() => world.pr(1, 'one', title, ROWS))
  world.check(
    'lower-text',
    3,
    /\?\? can be a request to wait: Conflicting rows/,
    () => world.facts(),
  )
  world.check('lower-text-watch', 0, /^api#1 one checks=2/, watchOnce(world))
  world.check('lower-text-lands-not', 1, /did not pass/, landOne(world))
}

function textCases(world: World): void {
  const facts = () => world.facts()

  world.step(() => world.goodPr('FAILURE'))
  world.check('red', 1, /a check is red/, facts)
  world.check('red-watch', 1, /api#1 one: 1 red/, watchOnce(world))
  world.check(
    'ci-state',
    0,
    /ok=1 run=0 failed: \[e2e: cancelled\] not-started: \[unit\]/,
    () => world.run('pr.ts', 'ci'),
  )

  world.step(() => world.pr(1, 'one', 'Added one', SHAPE))
  world.check('title', 1, /not in the commit style/, facts)

  world.step(() =>
    world.pr(1, 'one', '(feat): add one', 'The owner asked for this.'))
  world.check('narration', 1, /tells who asked: The owner asked/, facts)
  world.check('section', 1, /no section Verification/, facts)
}

function stateCases(world: World): void {
  const facts = () => world.facts()

  world.step(() =>
    world.goodPr('SUCCESS', { labels: [{ name: 'do-not-merge' }] }))
  world.check('label', 1, /a label asks to wait/, facts)

  world.step(() => world.goodPr('SUCCESS', {
    runs: [{
      id: 2,
      workflow_id: 1,
      event: 'pull_request',
      name: 'CI',
      status: 'in_progress',
      conclusion: null,
    }],
  }))
  world.check('hidden-job', 1, /a workflow run did not end: CI/, facts)
  world.check('hidden-job-watch', 1, /did not end: CI/, watchOnce(world))

  world.step(() =>
    world.goodPr('SUCCESS', { statusCheckRollup: [{ conclusion: 'SUCCESS' }] }))
  world.check('few-checks', 1, /1 checks, and a full list has 2/, facts)
  world.check('few-checks-watch', 1, /checks 1 of 2/, watchOnce(world))
}

function messageCases(world: World): void {
  const facts = () => world.facts()
  const message = (kind: string) => `${world.messages}/1.${kind}`

  world.step(() => {
    world.goodPr()
    writeFileSync(message('waits'), 'the new server\n')
  })
  world.check(
    'closer-waits',
    1,
    /the closer waits for: the new server/,
    facts,
  )
  world.check('closer-waits-watch', 1, /the closer waits for/, watchOnce(world))

  world.step(() => {
    rmSync(message('waits'))
    writeFileSync(message('subject'), '(feat): one (#1)\n')
  })
  world.check('subject-number', 1, /holds the number/, facts)

  world.step(() => {
    rmSync(message('subject'))
    writeFileSync(message('body'), '- a\n- b\n')
  })
  world.check('message-list', 1, /not one paragraph/, facts)

  world.step(() => rmSync(message('body')))
  world.check('no-message-watch', 1, /no squash message/, watchOnce(world))
  world.step(() => world.goodPr())
}

function branchCases(world: World): void {
  const facts = () => world.facts()
  const tree = world.tree('one')
  const land = (head: string) =>
    world.run('land.ts', 'api', '1', 'one', head, 'note')
  let old = ''

  world.step(() => {
    old = world.headOf('one')
    world.commit(tree, 'src/one/late.txt', 'b', '(fix): a fix in progress')
  })
  world.check('fix-in-progress', 1, /a fix can be in progress/, facts)

  world.step(() => world.push('one'))
  world.check('head-moved', 1, /not the one that you read/, () => land(old))
  world.check('short-hash', 1, /full hash/, () => land(old.slice(0, 8)))

  world.step(() => {
    world.git(
      tree,
      '-c',
      'commit.gpgsign=false',
      'commit',
      '-q',
      '--allow-empty',
      '-m',
      '(fix): x',
    )
    world.push('one')
  })
  world.check(
    'unsigned',
    1,
    /authored commits with no good signature/,
    facts,
  )

  world.step(() => {
    world.git(tree, 'reset', '-q', '--hard', 'HEAD^')
    world.git(tree, 'push', '-qf', 'origin', 'HEAD:refs/heads/one')
  })
  world.check(
    'good',
    0,
    () => new RegExp(`head=${world.headOf('one')}`),
    facts,
  )
  world.check('watch', 0, /^api#1 one checks=2/, watchOnce(world))

  world.step(() => {
    const { output } = watchOnce(world)()
    writeFileSync(`${world.root}/watch.txt`, `${output}\n`)
  })
  world.check('ready', 0, /== api#1 one/, () =>
    world.run('pr.ts', 'ready', `${world.root}/watch.txt`))
}

/** A local proof names each job that GitHub did not start. */
function localProofCases(world: World): void {
  const facts = () => world.facts('--local')
  const job = (id: number) =>
    [{ status: 'completed', conclusion: 'failure', id, name: 'unit' }]
  const comment = (login: string) => [{
    user: { login },
    body: `LOCAL VERIFIED ${world.headOf('one')}\n- \`unit\`: exit 0\n`
      + 'RESULT: ALL PASS',
  }]

  world.step(() => world.goodPr('FAILURE', { check_runs: job(20) }))
  world.check('local-no-comment', 1, /no comment LOCAL VERIFIED/, facts)

  world.step(() => world.put(world.prs, '1.comments', comment('other')))
  world.check('local-other-account', 1, /no comment LOCAL VERIFIED/, facts)

  world.step(() => world.put(world.prs, '1.comments', comment('tester')))
  world.check('local-proof', 0, /local proof: 1 jobs/, facts)
  world.check('local-needs-word', 1, /needs the word/, () =>
    world.run(
      'land.ts',
      '--local',
      'api',
      '1',
      'one',
      world.headOf('one'),
      'note',
    ))

  world.step(() => world.put(world.prs, '1.check_runs', job(23)))
  world.check('local-ran', 1, /unit ran and ended with failure/, facts)
  world.step(() => world.pr(1, 'one', '(feat): add one', ROWS))
}

/** A call that hangs ends at its limit. */
function hangCases(world: World): void {
  const real = `${world.gh}.real`
  let seconds = 0

  world.step(() => {
    renameSync(world.gh, real)
    writeFileSync(world.gh, `${BUN_LINE}\nawait Bun.sleep(40_000)\n`)
    chmodSync(world.gh, 0o755)
  })
  world.check('gh-hangs', 1, /api: no answer from GitHub/, () => {
    const begin = Date.now()
    const result = world.runWith({ GH_SECONDS: '1' }, 'pr.ts', 'watch', '0')
    seconds = Math.floor((Date.now() - begin) / 1000)
    return result
  })
  world.check('gh-hangs-short', 0, /^[0-9]$/, () => value(String(seconds)))
  world.step(() => renameSync(real, world.gh))
}

/** A branch stacked on "one". */
function stackCases(world: World): void {
  const file = `${world.root}/two.js`
  const facts = () => world.run('pr.ts', 'facts', 'api', '5', 'five')

  world.check('stack', 0, /five\/api at/, () =>
    world.run('worktree.ts', 'make', 'api:five:one'))
  world.check('stack-run', 0, /A5, 1 slots/, () =>
    world.run('make-run.ts', '--stacked', file, 'A5'))
  world.check('stack-below', 0, /"below": "one"/, () => show(file))

  world.step(() => {
    world.commit(world.tree('five'), 'src/five.txt', '5', '(feat): add five')
    world.push('five')
    world.pr(5, 'five', '(feat): add five', SHAPE)
  })
  world.check('stack-waits', 1, /the package waits for: A1/, facts)
  world.check('stack-commits', 1, /holds commits of the open api#1/, facts)
}

/**
 * `ready` keeps the order of the file and asks one time for what the pull
 * requests of a repository share.
 */
function readyCases(world: World): void {
  const list = `${world.root}/watch.txt`
  const calls = `${world.root}/gh/calls`
  const ready = () => world.run('pr.ts', 'ready', list)

  world.step(() => {
    writeFileSync(list, 'READY\napi#5 five checks=2\napi#1 one checks=2\n')
    writeFileSync(calls, '')
  })
  world.check(
    'ready-order',
    0,
    /== api#5 five.*== api#1 one.*free: /,
    () => {
      const { code, output } = ready()
      return { code, output: output.replaceAll('\n', ' ') }
    },
  )
  world.check('ready-shares', 0, /^1$/, () => {
    const lists = show(calls).output.match(/^pr list/gm) ?? []
    return value(String(lists.length))
  })
  world.check('ready-repeats', 0, /!! the package waits for: A1/, ready)
  world.check('ci-unknown-repo', 2, /no repository "web"/, () =>
    world.run('pr.ts', 'ci', 'api', 'web'))
  world.check('stack-lands-not', 1, /STOP/, () =>
    world.run('land.ts', 'api', '5', 'five', world.headOf('five'), 'note'))
}

export function mergeCheck(world: World): void {
  waitCases(world)
  textCases(world)
  stateCases(world)
  messageCases(world)
  branchCases(world)
  localProofCases(world)
  hangCases(world)
  stackCases(world)
  readyCases(world)
}
