/** The saved briefs of the packages. */
import { existsSync } from 'node:fs'

import {
  changeTime,
  events,
  joinPath,
  makeFolders,
  writeText,
} from './agents-files.ts'
import {
  agentsOf,
  folders,
  transcriptOf,
  type AgentsConfig,
} from './agents-runs.ts'
import { Expected, get, need, textOf } from './agents-text.ts'
import { splitWords } from './text.ts'

/** Returns the text of the first message to an agent. */
export function briefOf(transcript: string): string {
  for (const event of events(transcript)) {
    if (get(event, 'type') !== 'user') {
      continue
    }

    const content = need(need(event, 'message'), 'content')

    return Array.isArray(content)
      ? content.map(part => textOf(get(part, 'text', ''))).join('\n')
      : textOf(content)
  }

  throw new Expected(`${transcript} holds no message to the agent`)
}

/** Returns the transcripts of a stage of a package, the newest first. */
function transcriptsOf(config: AgentsConfig, name: string, stage: string): string[] {
  const found: { time: number, path: string }[] = []

  for (const folder of folders(config)) {
    for (const { id, label } of agentsOf(config, folder.path)) {
      const path = transcriptOf(folder.path, id)
      const words = splitWords(textOf(label))

      if (words.length === 0) {
        throw new RangeError('a label has no word')
      }

      if (words[0] === stage && words.at(-1) === name && existsSync(path)) {
        found.push({ time: changeTime(path), path })
      }
    }
  }

  return found
    .sort((one, two) => two.time - one.time || (one.path < two.path ? 1 : -1))
    .map(item => item.path)
}

/**
 * Saves the newest full brief of a package, and returns its path or null. The
 * brief of an agent that continues has no findings, so it is left out.
 */
export function savePrompt(
  config: AgentsConfig,
  name: string,
  stage: string,
): string | null {
  const folder = joinPath(config.state, 'prompts')
  const target = joinPath(folder, `${name}-${stage}.txt`)

  for (const path of transcriptsOf(config, name, stage)) {
    const text = briefOf(path)

    if (!text.startsWith('Continue ')) {
      makeFolders(folder)
      writeText(target, text)
      return target
    }
  }

  return existsSync(target) ? target : null
}
