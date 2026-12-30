/** A session with the transcripts of its agents. */
import {
  cpSync,
  mkdirSync,
  readdirSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'

import {
  makeFolder,
  removeFolder,
  runProgram,
  type Ended,
} from '@skills/common/testing'

import { makeFixture, type Fixture } from './fixture.ts'

/** A line of a journal that starts an agent. */
export function started(agentId: string, label: string): object {
  return { type: 'started', agentId, label }
}

/** A line of a journal that ends an agent. */
export function ended(agentId: string, type = 'result'): object {
  return { type, agentId }
}

/** A tool call in the content of an event. */
export function toolCall(input: unknown): object {
  return { type: 'tool_use', input }
}

/** A session in a temporary folder. */
export class Session {
  readonly root = makeFolder()
  readonly config: Fixture = makeFixture(this.root)
  readonly runs = `${this.root}/session/subagents/workflows`
  readonly notes = `${this.root}/notes`
  /** 30 seconds after a full minute, so that an age does not change. */
  readonly start = Date.now() - 270_000 - 30_000

  constructor() {
    this.put('notes/swarm.json', this.config)
    mkdirSync(`${this.notes}/state`)
  }

  remove(): void {
    removeFolder(this.root)
  }

  /** Writes a file below the root: a text, or an object as JSON. */
  put(name: string, value: string | Uint8Array | object): string {
    const path = join(this.root, name)
    const isText = typeof value === 'string' || value instanceof Uint8Array
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, isText ? value : JSON.stringify(value))
    return path
  }

  /** Writes events. A text stays as it is, for a broken line. */
  lines(name: string, items: readonly (string | object)[]): string {
    const lines = items.map(
      item => typeof item === 'string' ? item : JSON.stringify(item),
    )
    return this.put(
      `session/subagents/workflows/${name}`,
      lines.map(line => `${line}\n`).join(''),
    )
  }

  stamp(seconds = 0): string {
    return new Date(this.start + seconds * 1000).toISOString()
  }

  /** The first event of an agent, which names its worktree. */
  brief(words: string, slug: string): object {
    const content = `${words} in ${this.root}/wt/${slug}/api/`
    return { type: 'user', timestamp: this.stamp(), message: { content } }
  }

  /** An event of an agent. */
  said(content: unknown, type = 'assistant'): object {
    return { type, timestamp: this.stamp(60), message: { content } }
  }

  /** Makes each file of a run older. */
  age(run: string, minutes: number): void {
    const time = Date.now() / 1000 - minutes * 60 - 30

    for (const name of readdirSync(`${this.runs}/${run}`)) {
      utimesSync(`${this.runs}/${run}/${name}`, time, time)
    }
  }

  /** Runs a command, reads the files that it left, and puts the notes back. */
  runOnCopy<T>(
    command: string[],
    variables: Record<string, string | undefined>,
    read: () => T,
  ): [Ended, T] {
    const saved = `${this.root}/saved`
    cpSync(this.notes, saved, { recursive: true })

    try {
      const env = { SWARM_CONFIG: `${this.notes}/swarm.json`, ...variables }
      const result = runProgram(command, env, this.root)
      return [result, read()]
    } finally {
      removeFolder(this.notes)
      cpSync(saved, this.notes, { recursive: true })
      removeFolder(saved)
    }
  }
}
