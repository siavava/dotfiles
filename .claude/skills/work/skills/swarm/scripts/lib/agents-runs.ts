/** The workflow runs of a session and their agents. */
import { existsSync } from 'node:fs'
import { basename } from 'node:path'

import {
  canSeeFolder,
  changeTime,
  events,
  joinPath,
  linesOfFile,
  OsError,
  pathsIn,
  recordsOf,
} from './agents-files.ts'
import { get, need, str, textOf } from './agents-text.ts'
import type { Config } from './config.ts'
import type { Value } from './ordered-json.ts'
import { splitWords } from './text.ts'

/** The fields of the configuration that these functions read. */
export type AgentsConfig = Pick<Config, 'state' | 'transcripts' | 'worktrees'>

/** An agent that a run started. */
export interface Agent {
  id: string
  label: Value
  ended: boolean
}

/** A run folder of the session. */
export interface RunFolder {
  path: string
  /** The run is in the list or had an event a short time ago. */
  alive: boolean
}

/**
 * A run that is not in the list counts as alive for this time after its last
 * event. An agent with no event for this time is shown as silent.
 */
export const RECENT_SECONDS = 30 * 60

/** The brief of an agent is in its first events. */
const BRIEF_EVENTS = 12

/** Returns the file with the list of the runs. */
export function runsFile(config: AgentsConfig): string {
  return joinPath(config.state, 'runs.txt')
}

/** Returns the file with the agents that the operator marked as ended. */
export function endedFile(config: AgentsConfig): string {
  return joinPath(config.state, 'ended.txt')
}

/** Returns the time now in seconds. */
export function now(): number {
  return Date.now() / 1000
}

/** Yields each run folder of the session, and if the run is alive. */
export function* folders(config: AgentsConfig): Generator<RunFolder> {
  const root = config.transcripts
  const listed = recordsOf(runsFile(config))
  const missing = listed.filter(run => !canSeeFolder(joinPath(root, run)))

  if (missing.length > 0 || root === '') {
    throw new OsError(`no transcripts of ${missing[0] ?? 'this session'} in "${root}"`)
  }

  const limit = now() - RECENT_SECONDS

  for (const path of pathsIn(root, name => name.startsWith('wf_'))) {
    const files = pathsIn(path, name => name.endsWith('.jsonl'))
    const recent = files.some(file => changeTime(file) > limit)
    yield { path, alive: recent || listed.includes(basename(path)) }
  }
}

/** Returns the agents that a run started, in the order of their first start. */
export function agentsOf(config: AgentsConfig, folder: string): Agent[] {
  const started = new Map<string, Value>()
  const closed = new Set<string>()
  const journal = joinPath(folder, 'journal.jsonl')
  const marks = recordsOf(endedFile(config))

  for (const event of existsSync(journal) ? events(journal) : []) {
    const type = get(event, 'type')

    if (type === 'started') {
      const id = str(need(event, 'agentId'))
      started.set(id, get(event, 'label', '?'))
      closed.delete(id)
    } else if (type === 'result' || type === 'failed') {
      closed.add(str(need(event, 'agentId')))
    }
  }

  return [...started].map(([id, label]) => ({
    id,
    label,
    ended: closed.has(id) || marks.includes(`${basename(folder)} ${id}`),
  }))
}

/** Returns the path of the transcript of an agent. */
export function transcriptOf(folder: string, id: string): string {
  return joinPath(folder, `agent-${id}.jsonl`)
}

/** Yields the label and the transcript of each agent with no end. */
export function* running(
  config: AgentsConfig,
): Generator<{ label: Value, path: string }> {
  for (const folder of folders(config)) {
    for (const agent of folder.alive ? agentsOf(config, folder.path) : []) {
      const path = transcriptOf(folder.path, agent.id)

      if (!agent.ended && existsSync(path)) {
        yield { label: agent.label, path }
      }
    }
  }
}

/** Tells if the brief of an agent names the worktree of a slug. */
function namesWorktree(config: AgentsConfig, path: string, slug: string): boolean {
  const place = `${config.worktrees}/${slug}/`
  let count = 0

  for (const line of linesOfFile(path)) {
    count++

    if (line.includes(place)) {
      return true
    }

    if (count === BRIEF_EVENTS) {
      return false
    }
  }

  return false
}

/** The agents that work in a worktree, and those that can be at work there. */
export interface AtWork {
  sure: string[]
  unsure: string[]
}

/** Finds the agents that work in the worktree of a slug. */
export function atWork(config: AgentsConfig, slug: string): AtWork {
  const sure: string[] = []
  const unsure: string[] = []

  for (const { path: folder, alive } of folders(config)) {
    const run = basename(folder)

    for (const { id, label, ended } of agentsOf(config, folder)) {
      const path = transcriptOf(folder, id)

      if (ended) {
        continue
      }

      if (!existsSync(path)) {
        // An agent that starts now has a journal line before its file.
        unsure.push(...alive ? [`${str(label)} in ${run}, with no transcript`] : [])
      } else if (namesWorktree(config, path, slug)) {
        (alive ? sure : unsure).push(`${str(label)} in ${run}`)
      }
    }
  }

  return { sure, unsure }
}

/** Returns the last word of a label, which is the id of its package. */
function packageIn(label: Value): string {
  const word = splitWords(textOf(label)).at(-1)

  if (word === undefined) {
    throw new RangeError('a label has no word')
  }

  return word
}

/** Returns the build slots that each listed run holds now. */
export function heldSlots(
  config: AgentsConfig,
  slots: ReadonlyMap<string, number>,
): Map<string, number> {
  const held = new Map<string, number>()

  for (const { path, alive } of folders(config)) {
    const run = basename(path)
    const open = agentsOf(config, path).filter(agent => alive && !agent.ended)
    const names = new Set(open.map(agent => packageIn(agent.label)))

    const count = slots.get(run)

    if (names.size > 0 && count !== undefined) {
      held.set(run, Math.min(count, names.size))
    }
  }

  return held
}
