import { afterAll, beforeAll, describe, expect } from 'bun:test'
import { mkdirSync, rmSync } from 'node:fs'

import type { Ended } from '@skills/common/testing'

import { Recorder, type CheckOptions } from '../support/session-cases.ts'
import { ended, Session, started, toolCall } from '../support/session.ts'

const session = new Session()
const recorder = new Recorder('agents', session)
const { root, runs, notes } = session
const ONE = 'session/subagents/workflows/wf_one'

afterAll(() => {
  session.remove()
  recorder.finish()
})

function agents(args: string[], options?: CheckOptions): Ended {
  return recorder.run(args, options)
}

const LAST_LINE: CheckOptions = { stderr: 'last line' }

/** Events with each form of a call, a text and a result. */
function busy(): (string | object)[] {
  return [
    session.brief('Build', 'three'),
    session.said([{ type: 'text', text: `Plan:\n${'😀é'.repeat(300)}` }]),
    session.said([toolCall({ command: 'make\ntest' })]),
    session.said([toolCall({ description: 'Run it', command: 'x' })]),
    '{"type":"assistant","timestamp":null,"message":{"content":[{"type":"tool_use",'
      + '"input":{"z":1.0,"2":"it\'s","1":[true,null,1e-7,"\\u200b\\n"]}}]}}',
    session.said([
      { type: 'tool_result', content: 'out\n'.repeat(200) },
      { type: 'tool_result', content: [{ type: 'text', text: 'a "b" \'c\' é' }] },
      { type: 'tool_result' },
    ], 'user'),
    session.said([toolCall({ file_path: `/x/${'long'.repeat(100)}` })]),
    '',
    '{"type":"assis',
  ]
}

function build(): void {
  rmSync(runs, { recursive: true, force: true })

  session.lines('wf_one/journal.jsonl', [
    started('a', 'close A1'),
    started('b', 'build A3'),
    ended('a'),
    'not json',
    started('e', 'review (standard) A3'),
    ended('e'),
    started('e', 'review (standard) A3'),
    { type: 'started', agentId: 'n' },
  ])
  session.lines('wf_one/agent-a.jsonl', [session.brief('Close with findings', 'one')])
  session.lines('wf_one/agent-b.jsonl', busy())
  session.lines('wf_one/agent-e.jsonl', [session.brief('Review', 'three')])
  session.lines('wf_one/agent-n.jsonl', [session.said('no list')])

  // Nobody recorded this run. It counts while it has a recent event.
  session.lines('wf_two/journal.jsonl', [
    started('c', 'close A12'),
    started('f', 'build A7'),
    started('g', 'close A1'),
    ended('g', 'failed'),
  ])
  session.lines('wf_two/agent-c.jsonl', [
    ...Array.from({ length: 11 }, () => session.said('wait')),
    session.brief('Close', 'twelve'),
    session.brief('Close', 'late'),
  ])
  session.lines('wf_two/agent-g.jsonl', [{
    type: 'user',
    message: { content: [{ text: 'Close é😀' }, {}, { text: 'two\r\nlines' }] },
  }])

  session.lines('wf_old/journal.jsonl', [started('h', 'build A9'), started('i', 'x')])
  session.lines('wf_old/agent-h.jsonl', [session.brief('Build', 'nine')])
  session.lines('wf_empty/note.txt', ['x'])
  session.age('wf_old', 45)
  session.put('notes/state/runs.txt', 'wf_one\nwf_one\n')
}

describe('agents.ts', () => {
  beforeAll(build)

  recorder.test('the usage, for each wrong form', () => {
    for (const args of [
      [],
      ['now', 'x'],
      ['on'],
      ['ended', 'wf_one', '--agent'],
      ['ended', 'wf_one', '--other'],
      ['else'],
    ]) {
      expect(agents(args).code).toBe(2)
    }
  })

  recorder.test('now', () => {
    expect(agents(['now']).stdout).toContain('build A3')
  })

  recorder.test('now shows a silent agent of a listed run', () => {
    session.put('notes/state/runs.txt', 'wf_one\nwf_old\n')
    expect(agents(['now']).stdout).toMatch(/build A9 .*silent 45 min/)
    session.put('notes/state/runs.txt', 'wf_one\n')
  })

  recorder.test('said', () => {
    expect(agents(['said', 'A3']).stdout).toContain('GOT')
    expect(agents(['said', 'A3', '100']).stdout).toContain('SAY')

    for (const count of ['1', '0', '4']) {
      expect(agents(['said', 'A3', count]).code).toBe(0)
    }

    expect(agents(['said', 'nobody']).stdout).toBe('')
    expect(agents(['said', 'A3', '2', 'more']).code).toBe(0)

    for (const wrong of ["it's", '-2', ' 4 ']) {
      expect(agents(['said', 'A3', wrong], LAST_LINE).code).toBe(2)
    }
  })

  recorder.test('on', () => {
    expect(agents(['on', 'three']).code).toBe(0)
    expect(agents(['on', 'twelve']).code).toBe(0)
    // An agent with no transcript can be at work in each folder.
    expect(agents(['on', 'one'])).toMatchObject({ code: 2, stderr: '' })
    // The name of this worktree is after the first 12 events.
    expect(agents(['on', 'late']).stdout).toContain('with no transcript')
    expect(agents(['on', 'nine']).stdout).toContain('build A9 in wf_old')
  })

  recorder.test('on, when no agent works', () => {
    session.put('notes/state/ended.txt', 'wf_two f\n')
    expect(agents(['on', 'one'])).toMatchObject({ code: 1 })
    expect(agents(['on', 'nine']).code).toBe(2)
    rmSync(`${notes}/state/ended.txt`)
  })

  recorder.test('prompt', () => {
    expect(agents(['prompt', 'A1', 'close']).code).toBe(0)
    expect(agents(['prompt', 'A3', 'review']).code).toBe(0)
    expect(agents(['prompt', 'A3', 'close']).code).toBe(1)
    expect(agents(['prompt', 'A7', 'build']).code).toBe(1)
  })

  recorder.test('prompt leaves out a brief that continues, and keeps an old one', () => {
    session.lines('wf_one/agent-a.jsonl', [session.brief('Continue the close', 'one')])
    session.lines('wf_two/agent-g.jsonl', [session.brief('Continue the close', 'one')])
    expect(agents(['prompt', 'A1', 'close']).code).toBe(1)
    session.put('notes/state/prompts/A1-close.txt', 'old')
    expect(agents(['prompt', 'A1', 'close']).code).toBe(0)
    rmSync(`${notes}/state/prompts`, { recursive: true })
    build()
  })

  recorder.test('ended', () => {
    expect(agents(['ended', 'wf_one']).code).toBe(1)
    expect(agents(['ended', 'wf_one', '--agent', 'build A3']).stderr)
      .toMatch(/in the last minute\. If it is dead, wait \d+ seconds and try again/)
    expect(agents(['ended', 'wf_two', '--agent', 'build A7']).code).toBe(0)
    expect(agents(['ended', 'wf_none']).code).toBe(2)
    expect(agents(['ended', 'wf_none', '--stopped']).code).toBe(2)
    session.age('wf_one', 2)
    expect(agents(['ended', 'wf_one', '--agent', 'build A3']).stdout).toContain('stays')
    expect(agents(['ended', 'wf_one', '--agent', 'nobody']).code).toBe(1)
    expect(agents(['ended', 'wf_one', '--stopped']).stdout).toContain('off the list')
    build()
  })

  recorder.test('ended, for a run with no transcripts', () => {
    session.put('notes/state/runs.txt', 'wf_gone\nwf_one\n')
    expect(agents(['on', 'one']).code).toBe(2)
    expect(agents(['now']).stderr).toContain('no transcripts of wf_gone')
    expect(agents(['ended', 'wf_gone']).code).toBe(2)
    expect(agents(['ended', 'wf_gone', '--stopped']).code).toBe(0)
    session.put('notes/state/runs.txt', 'wf_one\n')
  })

  recorder.test('faults of a transcript end with 2', () => {
    for (const text of ['[]\n', '{"timestamp":"today"}\n']) {
      session.put(`${ONE}/agent-b.jsonl`, text)
      expect(agents(['now'], { stderr: 'free' }).code).toBe(2)
    }

    session.put(`${ONE}/agent-b.jsonl`, '{"type":"assistant"}\n')
    const { code, stderr } = agents(['prompt', 'A3', 'build'])
    expect(code).toBe(2)
    expect(stderr).toEndWith('agent-b.jsonl holds no message to the agent\n')
    build()
  })

  recorder.test('a transcript with half of a character does not stop a command', () => {
    const half = Buffer.from('{"text":"é').subarray(0, -1)
    const pair = session.said([toolCall({ command: 'a\ud83d' })])

    session.put(`${ONE}/agent-b.jsonl`, Buffer.concat([
      Buffer.from(`${JSON.stringify(session.brief('Build \ud83d', 'three'))}\n`),
      Buffer.from(`${JSON.stringify(pair)}\n`),
      half,
    ]))
    expect(agents(['now']).stdout).toContain('a\ufffd\n')
    expect(agents(['said', 'A3']).stdout).toContain('RUN a\ufffd\n')
    expect(agents(['on', 'three']).code).toBe(0)
    expect(agents(['prompt', 'A3', 'build']).code).toBe(0)
    build()
  })

  recorder.test('faults of a journal end with 2', () => {
    session.put(`${ONE}/journal.jsonl`, '{"type":"started","label":"x"}\n')
    expect(agents(['on', 'one']).stderr).toBe("agents: 'agentId'\n")
    session.put(`${ONE}/journal.jsonl`, '7\n')
    expect(agents(['on', 'one'], LAST_LINE).stderr).toContain("'int' object")
    session.put(`${ONE}/journal.jsonl`, '{"type":"started","agentId":"b","label":null}\n')
    expect(agents(['on', 'three']).stdout).toBe('None in wf_one\n')
    build()
  })

  recorder.test('faults of the configuration end with 2', () => {
    expect(agents(['now'], { env: { SWARM_CONFIG: undefined } }).code).toBe(2)
    expect(agents(['now'], { env: { SWARM_CONFIG: `${root}/none` } }).code).toBe(2)

    session.put('notes/swarm.json', { ...session.config, transcripts: 'auto' })
    session.put('notes/state/runs.txt', '')
    const env = { CLAUDE_CODE_SESSION_ID: undefined }
    expect(agents(['on', 'one'], { env }).stderr).toContain('of this session')
    // A folder with the name of the run in the current folder is not the run.
    mkdirSync(`${root}/wf_x`)
    for (const more of [[], ['--stopped']]) {
      const { code, stderr } = agents(['ended', 'wf_x', ...more], { env })
      expect(code).toBe(2)
      expect(stderr).toContain('auto found no session')
    }
    rmSync(`${root}/wf_x`, { recursive: true })
    session.put('notes/state/runs.txt', 'wf_one\n')

    session.put('notes/swarm.json', { ...session.config, state: `${root}/none/state` })
    expect(agents(['on', 'three']).code).toBe(0)
    expect(agents(['ended', 'wf_two', '--agent', 'x']).stderr).toContain('ended.txt')
    session.put('notes/swarm.json', session.config)
  })
})
