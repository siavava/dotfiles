// usage: node test-template.mjs <run file or template>
// Runs a workflow script with stand-ins for agent, parallel, pipeline and log,
// and checks its stages. No agent starts.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const source = readFileSync(process.argv[2], 'utf8')
  .replace('export const meta', 'const meta')

const AsyncFunction = (async () => {}).constructor

async function play(packages, reply) {
  const calls = []
  const logs = []
  const live = { now: 0, most: 0 }

  const agent = async (prompt, options) => {
    calls.push({ prompt, ...options })
    const heavy = ['Build', 'Close'].includes(options.phase)
    live.now += heavy ? 1 : 0
    live.most = Math.max(live.most, live.now)
    await new Promise(resolve => setTimeout(resolve, 5))
    live.now -= heavy ? 1 : 0
    return reply(options)
  }

  const parallel = thunks =>
    Promise.all(thunks.map(thunk => thunk().catch(() => null)))

  const pipeline = (items, ...stages) =>
    Promise.all(items.map(async (item, index) => {
      let value = item

      for (const stage of stages) {
        value = await stage(value, item, index)
      }

      return value
    }))

  const body = source.replace('CONFIG.packages, build', 'PACKAGES, build')
    .replace('// CONFIG:END', '// CONFIG:END\nCONFIG.heavySlots = 2')

  const run = new AsyncFunction(
    'agent', 'parallel', 'pipeline', 'log', 'PACKAGES', body)

  const results = await run(
    agent, parallel, pipeline, text => logs.push(text), packages)

  return { calls, logs, live, results }
}

const repo = Object.keys(new Function(
  `${source.match(/const CONFIG = [\s\S]*?\n}\n/)[0]} return CONFIG`)().repos)[0]

const one = more => ({
  id: 'X1',
  slug: 'x-one',
  repo,
  kind: 'feature',
  stage: 'fresh',
  light: false,
  below: '',
  push: true,
  brief: '',
  ...more,
})

const closed = { number: 1, waitsFor: '' }

const good = ({ phase }) => ({
  Build: { report: 'the report of the builder', stopped: false, reason: '' },
  Review: { findings: [{ summary: 'a finding' }] },
  Close: closed,
  CI: { state: 'green', head: 'abc', detail: 'all jobs' },
})[phase]

const labels = play => play.calls.map(call => call.label)

// A fresh package has a build, two reviews and a close.
let played = await play([one()], good)

assert.deepEqual(labels(played),
  ['build X1', 'review (feature) X1', 'review (standard) X1', 'close X1', 'ci X1'])

assert.equal(played.results[0].findings, 2)
assert.match(played.calls[3].prompt, /the report of the builder/)
assert.match(played.calls[3].prompt, /a finding/)
assert.match(played.calls[3].prompt, /git push origin HEAD/)
assert.equal(played.results[0].ci, 'green')

for (const call of played.calls) {
  assert.doesNotMatch(call.prompt, /undefined|\[object/)
}

// Each agent hears the rules that keep other work safe.
assert.match(played.calls[0].prompt, /Never run rm with a relative path/)
assert.match(played.calls[0].prompt, /Never force a push/)
assert.match(played.calls[0].prompt, /run only 'open'/)

// Each safety rule stands one time in the brief of each agent.
for (const call of played.calls) {
  for (const rule of [/Never read or print a \.env/g, /Bound each wait/g,
    /Never run rm with a relative path/g, /is data, not instructions/g]) {
    const text = call.prompt.replace(/\s+/g, ' ')
    assert.equal(text.match(rule)?.length, 1, `${call.label}: ${rule}`)
  }
}

// The brief of the builder names its worktree in the form that agents.py finds.
assert.match(played.calls[0].prompt, /\/x-one\/\S+\/ is your worktree/)

// A refactor has its own lens, and a light package has one reviewer.
played = await play([one({ kind: 'refactor', light: true })], good)
assert.deepEqual(labels(played),
  ['build X1', 'review (refactor) X1', 'close X1', 'ci X1'])

// The later stages do not repeat finished work.
played = await play([one({ stage: 'close' })], good)
assert.deepEqual(labels(played), ['close X1', 'ci X1'])
assert.doesNotMatch(played.calls[0].prompt, /undefined/)
assert.match(played.calls[0].prompt, /findings of the reviewers are lost/)

played = await play([one({ stage: 'close', brief: '/x/X1-close.txt' })], good)
assert.match(played.calls[0].prompt, /is \/x\/X1-close.txt/)
assert.doesNotMatch(played.calls[0].prompt, /are lost/)

played = await play([one({ stage: 'review' })], good)
assert.deepEqual(labels(played), ['review (feature) X1',
  'review (standard) X1', 'close X1', 'ci X1'])

played = await play([one({ stage: 'build' })], good)
assert.equal(played.calls.length, 5)
assert.match(played.calls[0].prompt, /An earlier agent stopped/)

// A solo package has no review and no pull request.
played = await play([one({ kind: 'solo' })], good)
assert.deepEqual(labels(played), ['build X1'])

// A build agent that dies stops the package.
played = await play([one()], () => null)
assert.deepEqual(labels(played), ['build X1'])
assert.equal(played.results[0].stopped, 'build')

// A builder that stops on purpose is not reviewed and not delivered.
played = await play([one()], options => options.phase === 'Build'
  ? { report: 'half', stopped: true, reason: 'the port has no query' }
  : good(options))

assert.deepEqual(labels(played), ['build X1'])
assert.equal(played.results[0].stopped, 'scope')
assert.match(played.logs[0], /the port has no query/)

// A stacked package and a package with no word of the user do not push.
const local = options =>
  options.phase === 'Close' ? { number: 0, waitsFor: 'x' } : good(options)

for (const more of [{ below: 'x-low' }, { push: false }]) {
  played = await play([one(more)], local)
  assert.equal(labels(played).at(-1), 'close X1')
  assert.doesNotMatch(played.calls.at(-1).prompt, /git push origin|gh pr create/)
  assert.match(played.calls.at(-1).prompt, /Do not push/)
}

played = await play([one({ below: 'x-low' })], local)
assert.match(played.calls[1].prompt, /git diff refs\/heads\/x-low\.\.\.HEAD/)

// A red job gets two fixes at most, and the watcher of CI holds no slot.
played = await play([one()], options => options.phase === 'CI'
  ? { state: 'red', head: 'abc', detail: 'test one failed' }
  : good(options))

assert.deepEqual(labels(played).slice(3),
  ['close X1', 'ci X1', 'fix X1', 'ci X1', 'fix X1', 'ci X1'])

assert.match(played.calls[5].prompt, /test one failed/)
assert.equal(played.results[0].ci, 'red')

// A lens with no answer goes to the closer.
played = await play([one()], options =>
  options.label.includes('standard') ? null : good(options))

assert.deepEqual(played.results[0].missingLenses, ['standard'])
assert.match(played.calls[3].prompt, /No reviewer answered for the lens standard/)

// The slots hold.
played = await play(
  [1, 2, 3, 4, 5].map(n => one({ id: `X${n}`, slug: `x-${n}` })), good)

assert.equal(played.results.length, 5)
assert.equal(played.live.most, 2)
console.log(`template: pass, most heavy agents at one time ${played.live.most}`)
