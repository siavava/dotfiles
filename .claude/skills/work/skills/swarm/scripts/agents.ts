#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * The agents of the workflow runs of this session, from their transcripts.
 *
 * usage: agents.ts now                    each running agent and its last command
 *        agents.ts said <word> [count]    the last events of an agent by label
 *        agents.ts on <slug>              does an agent work in this worktree?
 *        agents.ts prompt <id> <stage>    save the last brief of a package
 *        agents.ts ended <run id>         take a finished run off the list
 *        agents.ts ended <run id> --agent "<label>"   one agent of it is dead
 *        agents.ts ended <run id> --stopped           the whole run was stopped
 *
 * With --agent or --stopped, "ended" refuses while such an agent wrote an event
 * in the last minute. Stop the agent, wait one minute, and run it again.
 *
 * "on" ends with 0 for yes, 1 for no, and 2 when the answer is not known. A
 * caller that removes a folder must accept only 1.
 */
import { wholeNumber } from '@skills/common/numbers'
import { runMain, Stop, terminal } from '@skills/common/output'
import { help } from '@skills/common/usage'

import {
  endRun,
  Expected,
  savePrompt,
  showNow,
  showOn,
  showSaid,
  type AgentsConfig,
} from '#agents'
import { loadConfig } from '#config'

/** The events that `said` prints when the caller gives no count. */
const SAID_COUNT = 5

function said(config: AgentsConfig, word: string, count?: string): number {
  const lines = count === undefined ? SAID_COUNT : wholeNumber(count, 'the count')
  showSaid(config, word, lines)
  return 0
}

function prompt(config: AgentsConfig, name: string, stage: string): number {
  const path = savePrompt(config, name, stage)
  terminal.say(path ?? `no brief of the stage ${stage} for ${name}`)
  return path === null ? 1 : 0
}

/** Tells if the arguments after `ended` have one of its three forms. */
function isEnding(rest: readonly string[]): boolean {
  return rest.length === 1
    || (rest.length === 2 && rest[1] === '--stopped')
    || (rest.length === 3 && rest[1] === '--agent')
}

/** Runs the command that the arguments name. */
function runCommand(config: AgentsConfig, args: readonly string[]): number {
  const [command, ...rest] = args
  const [first = '', second = '', third = ''] = rest

  if (command === 'now' && rest.length === 0) {
    showNow(config)
    return 0
  }

  if (command === 'said' && rest.length > 0) {
    return said(config, first, rest[1])
  }

  if (command === 'on' && rest.length === 1) {
    return showOn(config, first)
  }

  if (command === 'prompt' && rest.length === 2) {
    return prompt(config, first, second)
  }

  if (command === 'ended' && isEnding(rest)) {
    return endRun(config, first, { stopped: second === '--stopped', label: third })
  }

  return help()
}

/** Ends with 2 after each error, because 1 means "no agent" here. */
function main(): number {
  const config = loadConfig()

  try {
    return runCommand(config, process.argv.slice(2))
  } catch (error) {
    if (error instanceof Stop) {
      throw error
    }

    const { message, stack } = error as Error

    if (!(error instanceof Expected)) {
      terminal.warn(stack ?? message)
    }

    terminal.warn(`agents: ${message}`)
    return 2
  }
}

if (import.meta.main) {
  await runMain(main)
}
