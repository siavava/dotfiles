/** The agents of two runs, their briefs, and the end of a run. */
import { appendFileSync, rmSync } from 'node:fs'

import { ended, show, started, touch, type World } from './world.ts'

/**
 * In `wf_one` the agent of "one" ended, and an agent works in "three". Nobody
 * recorded `wf_two`.
 */
function workCases(world: World): void {
  world.step(() => {
    world.journal(
      'wf_one',
      started('a', 'close A1'),
      started('b', 'build A3'),
      ended('a'),
    )
    world.brief('wf_one', 'a', 'Close with findings', 'one')
    world.brief('wf_one', 'b', 'Build', 'three')

    const call = { type: 'tool_use', input: { command: 'make test' } }
    const event = {
      type: 'assistant',
      timestamp: new Date().toISOString(),
      message: { content: [call] },
    }
    // The agent still writes its last line.
    appendFileSync(
      world.transcript('wf_one', 'b'),
      `${JSON.stringify(event)}\n{"type":"assis\n`,
    )
  })
  world.check('agents-now', 0, /build A3 .*make test/, () =>
    world.run('agents.ts', 'now'))
  world.check('agents-said', 0, /RUN make test/, () =>
    world.run('agents.ts', 'said', 'A3', '3'))
  world.check('agent-on', 0, /build A3/, () =>
    world.run('agents.ts', 'on', 'three'))
  world.check('agent-off', 1, /no agent works/, () =>
    world.run('agents.ts', 'on', 'one'))
  world.check('run-at-work', 2, /an agent has this worktree/, () =>
    world.run('make-run.ts', `${world.root}/two.js`, 'A3:build'))
}

/** A run that nobody recorded still counts, also when it is silent. */
function unlistedCases(world: World): void {
  const onTwelve = () => world.run('agents.ts', 'on', 'twelve')

  world.step(() => {
    world.journal('wf_two', started('c', 'close A12'))
    world.brief('wf_two', 'c', 'Close other findings', 'twelve')
  })
  world.check('agent-not-listed', 0, /close A12/, onTwelve)
  world.step(() => world.age('wf_two'))
  world.check('agent-silent', 2, /not known: close A12/, onTwelve)
  world.step(() => touch(world.transcript('wf_two', 'c')))

  // One agent of wf_one works, so the run holds one slot of two.
  world.check('slots-held', 2, /held: wf_one 1/, () =>
    world.run('make-run.ts', '--slots', '2', `${world.root}/two.js`, 'A1:review'))
}

/**
 * The brief of A1 is never that of A12, and a brief that continues has no
 * findings.
 */
function briefCases(world: World): void {
  const file = `${world.root}/two.js`
  const saved = `${world.notes}/state/prompts/A1-close.txt`

  world.check('prompt-id', 0, /A1-close.txt/, () =>
    world.run('agents.ts', 'prompt', 'A1', 'close'))
  world.check('prompt-text', 0, /Close with findings/, () => show(saved))
  world.check('prompt-none', 1, /no brief of the stage close for A3/, () =>
    world.run('agents.ts', 'prompt', 'A3', 'close'))

  world.step(() => {
    rmSync(`${world.runs}/wf_one/journal.jsonl`)
    world.journal(
      'wf_one',
      started('a', 'close A1'),
      started('d', 'close A1'),
      ended('a'),
      ended('d'),
      started('b', 'build A3'),
    )
    world.brief('wf_one', 'd', 'Continue the close', 'one')
  })
  world.check('run-saves-brief', 0, /A1, 1 slots/, () =>
    world.run('make-run.ts', file, 'A1:close'))
  world.check('run-has-brief', 0, /prompts\/A1-close.txt/, () => show(file))
  world.check('prompt-kept', 0, /Close with findings/, () => show(saved))
}

/** The operator states an end, for one agent or for a stopped run. */
function endCases(world: World): void {
  const end = (...args: string[]) => () => world.run('agents.ts', 'ended', ...args)
  const onOne = () => world.run('agents.ts', 'on', 'one')

  world.check('ended-refuses', 1, /No result yet: build A3/, end('wf_one'))
  world.check(
    'ended-too-early',
    2,
    /wrote an event in the last minute/,
    end('wf_one', '--agent', 'build A3'),
  )

  world.step(() => appendFileSync(`${world.notes}/state/runs.txt`, 'wf_gone\n'))
  world.check('agent-not-known', 2, /no transcripts of wf_gone/, onOne)
  world.check('gone-refuses', 2, /add --stopped/, end('wf_gone'))
  world.check('gone-stopped', 0, /off the list/, end('wf_gone', '--stopped'))

  world.step(() => world.journal('wf_one', started('z', 'build P1')))
  world.check('agent-no-file', 2, /with no transcript/, onOne)

  world.step(() => world.age('wf_one'))
  world.check('agent-shown-silent', 0, /build A3 .*silent 31 min/, () =>
    world.run('agents.ts', 'now'))
  world.check(
    'ended-one',
    0,
    /stays on the list. No result yet: build P1/,
    end('wf_one', '--agent', 'build A3'),
  )

  world.step(() => {
    touch(world.transcript('wf_one', 'b'))
    world.journal('wf_one', { type: 'failed', agentId: 'z' })
  })
  world.check('ended-frees', 1, /no agent works in three/, () =>
    world.run('agents.ts', 'on', 'three'))
  world.check('run-ended', 0, /wf_one is off the list/, end('wf_one'))
}

/** A solo package has a record of its own. */
function soloCases(world: World): void {
  world.step(() => {
    world.put(`${world.notes}/state/state.json`, 'launched.P1', 'wf_one')
  })
  world.check('solo-audit', 1, /P1: its run wf_one ended/, () =>
    world.run('plan.ts', 'audit'))
  world.check('solo-done', 0, /(?:)/, () =>
    world.run('plan.ts', 'done', 'solo:wf_one', 'P1'))
  world.check('solo-clear', 0, /removed the branch measure/, () =>
    world.run(
      'worktree.ts',
      'clear',
      'api',
      'measure',
      'solo',
      world.headOf('measure'),
    ))
}

export function agents(world: World): void {
  workCases(world)
  unlistedCases(world)
  briefCases(world)
  endCases(world)
  soloCases(world)
}
