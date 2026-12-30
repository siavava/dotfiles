/** The end of a run or of one agent, which the operator states. */
import { existsSync } from 'node:fs'

import {
  addText,
  canSeeFolder,
  changeTime,
  joinPath,
  recordsOf,
  writeText,
} from './agents-files.ts'
import {
  agentsOf,
  endedFile,
  now,
  runsFile,
  transcriptOf,
  type Agent,
  type AgentsConfig,
} from './agents-runs.ts'
import { Expected, str, writable } from './agents-text.ts'
import { NO_SESSION } from './config.ts'
import { terminal, type Output } from './output.ts'

/** A stop is refused while an agent wrote an event in this time. */
const STOP_SECONDS = 60

/** Which agents of a run ended: none, all of them, or those with a label. */
export type Ending = { stopped: boolean, label: string }

/** Stops when a run is not known, or when it has no transcripts. */
function checkRun(config: AgentsConfig, run: string, stopped: boolean): void {
  if (config.transcripts === '') {
    throw new Expected(`${NO_SESSION}. Give the path in "transcripts"`)
  }

  const known = canSeeFolder(joinPath(config.transcripts, run))

  if (!recordsOf(runsFile(config)).includes(run) && !known) {
    throw new Expected(`no run ${run}`)
  }

  if (!known && !stopped) {
    throw new Expected(`no transcripts of ${run}. If it was stopped, add --stopped`)
  }
}

/** Stops when one of the agents wrote an event in the last minute. */
function refuseActive(folder: string, agents: readonly Agent[]): void {
  const limit = now() - STOP_SECONDS

  for (const { id, label } of agents) {
    const path = transcriptOf(folder, id)

    if (existsSync(path) && changeTime(path) > limit) {
      const wait = Math.ceil(changeTime(path) - limit)
      throw new Expected(
        `${str(label)} wrote an event in the last minute. `
        + `If it is dead, wait ${wait} seconds and try again`,
      )
    }
  }
}

/**
 * Marks agents as ended, and takes a run with no open agent off the list.
 * Returns the exit code.
 */
export function endRun(
  config: AgentsConfig,
  run: string,
  { stopped, label }: Ending,
  output: Output = terminal,
): number {
  checkRun(config, run, stopped)

  const folder = joinPath(config.transcripts, run)
  const open = agentsOf(config, folder).filter(agent => !agent.ended)
  const chosen = open.filter(agent => stopped || agent.label === label)
  refuseActive(folder, chosen)
  addText(endedFile(config), chosen.map(agent => `${run} ${agent.id}\n`).join(''))

  const left = open.filter(agent => !chosen.includes(agent))

  if (left.length > 0) {
    const names = left.map(agent => str(agent.label)).join(', ')
    output.say(writable(`${run} stays on the list. No result yet: ${names}`))
    return chosen.length > 0 ? 0 : 1
  }

  const rest = recordsOf(runsFile(config)).filter(item => item !== run)
  writeText(runsFile(config), rest.map(item => `${item}\n`).join(''))
  output.say(`${run} is off the list`)
  return 0
}
