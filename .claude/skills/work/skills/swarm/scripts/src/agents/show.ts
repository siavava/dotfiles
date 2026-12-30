/** The texts that show the running agents. */
import { basename, dirname } from 'node:path'

import type { Value } from '@skills/common/json'
import { terminal, type Output } from '@skills/common/output'
import { firstPart, lastPart, padded } from '@skills/common/text'

import { changeTime, events } from './files.ts'
import {
  atWork,
  now,
  RECENT_SECONDS,
  running,
  type AgentsConfig,
} from './runs.ts'
import { get, isTrue, need, str, textOf, writable } from './text.ts'

/** The characters of one event that `said` prints. */
const SAID = 330

const STAMP = /^(\d{4}-\d\d-\d\d)[\s\S](\d\d:\d\d(?::\d\d(?:[.,]\d+)?)?)([+-]\d\d:?\d\d)?$/

/** Returns the content parts of an event. */
export function partsOfEvent(event: Value): Value[] {
  const content = get(get(event, 'message', new Map()), 'content')
  return Array.isArray(content) ? content : []
}

/** Returns a tool call as one line. */
export function action(part: Value): string {
  const given = get(part, 'input', new Map())
  const shown = ['description', 'command', 'file_path']
    .map(key => get(given, key))
    .find(isTrue)

  return str(shown ?? str(given)).replaceAll('\n', ' ')
}

/** Returns the time stamp of an event, or an empty text. */
function stampOf(event: Value): string {
  const stamp = get(event, 'timestamp')
  return isTrue(stamp) ? textOf(stamp) : ''
}

/** Returns the minutes from a time stamp to a time in milliseconds. */
export function age(stamp: string, time: number = Date.now()): number {
  if (stamp === '') {
    return 0
  }

  const [, day, clock, zone] = STAMP.exec(stamp.replaceAll('Z', '+00:00')) ?? []
  const start = Date.parse(`${day}T${clock?.replace(',', '.')}${zone}`)

  if (zone === undefined || Number.isNaN(start)) {
    throw new TypeError(`not a time stamp with its zone: '${stamp}'`)
  }

  return Math.floor((time - start) / 60_000)
}

/** Returns the time of the first event and the text of the last tool call. */
function summaryOf(path: string): { first: string, last: string } {
  let first = ''
  let last = ''

  for (const event of events(path)) {
    const stamp = stampOf(event)
    first ||= stamp

    for (const part of partsOfEvent(event)) {
      if (get(part, 'type') === 'tool_use') {
        last = `${stamp.slice(11, 16)} ${firstPart(action(part), 120)}`
      }
    }
  }

  return { first, last }
}

/** Prints the age and the last tool call of each running agent. */
export function showNow(config: AgentsConfig, output: Output = terminal): void {
  for (const { label, path } of running(config)) {
    const { first, last } = summaryOf(path)
    const silent = Math.floor(Math.trunc(now() - changeTime(path)) / 60)
    const mark = silent * 60 >= RECENT_SECONDS ? `silent ${silent} min | ` : ''
    const name = padded(textOf(label), 24)
    const minutes = String(age(first)).padStart(4)

    output.say(writable(
      `${name} ${basename(dirname(path))} ${minutes} min | ${mark}${last}`,
    ))
  }
}

/** Returns the lines of one event for `said`. */
export function saidIn(event: Value): string[] {
  const stamp = stampOf(event).slice(11, 16)

  return partsOfEvent(event).flatMap(part => {
    const kind = get(part, 'type')

    if (kind === 'tool_use') {
      return [`${stamp} RUN ${firstPart(action(part), SAID)}`]
    }

    if (kind === 'text' && get(event, 'type') === 'assistant') {
      return [`${stamp} SAY ${firstPart(textOf(need(part, 'text')), SAID)}`]
    }

    return kind === 'tool_result'
      ? [`${stamp} GOT ${lastPart(str(get(part, 'content')), SAID)}`]
      : []
  })
}

/** Prints the last events of each running agent with a word in its label. */
export function showSaid(
  config: AgentsConfig,
  word: string,
  count: number,
  output: Output = terminal,
): void {
  for (const { label, path } of running(config)) {
    if (!textOf(label).includes(word)) {
      continue
    }

    const lines: string[] = []

    for (const event of events(path)) {
      lines.push(...saidIn(event))
    }

    output.say(writable(`===== ${str(label)}`))
    output.say(writable(
      lines.slice(-count).map(line => line.replaceAll('\n', ' ')).join('\n'),
    ))
  }
}

/** Prints the agents that work in a worktree and returns the exit code. */
export function showOn(
  config: AgentsConfig,
  slug: string,
  output: Output = terminal,
): number {
  const { sure, unsure } = atWork(config, slug)

  if (unsure.length > 0 && sure.length === 0) {
    output.say(writable(
      `not known: ${unsure.join(', ')}. Use agents.ts ended when it is dead`,
    ))
    return 2
  }

  output.say(writable(sure.join(', ') || `no agent works in ${slug}`))
  return sure.length > 0 ? 0 : 1
}
