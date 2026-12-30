/** The faults of a configuration that `config.ts check` reports. */
import { existsSync } from 'node:fs'

import { NO_SESSION, REPO_TEXTS, TEXTS, type Config } from './config.ts'
import { isFolder } from './files.ts'
import { holds } from './paths.ts'

/** The two folders at the end of `transcripts`. */
const RUNS = '/subagents/workflows'

/** Returns the fault of the transcript folder in a list, or an empty list. */
function transcriptFaults(folder: string): string[] {
  if (folder === '') {
    return [`"transcripts": ${NO_SESSION}. Give the path of the folder`]
  }

  if (!folder.endsWith(RUNS)) {
    return [`"transcripts" does not end with ${RUNS}`]
  }

  // The two last folders appear with the first agent of a session.
  const session = folder.slice(0, -RUNS.length).replace(/\/+$/, '') || '/'
  return isFolder(session) ? [] : [`"transcripts": no session folder ${session}`]
}

/** Returns each path that does not exist or is in the wrong place. */
export function pathFaults(config: Config): string[] {
  const wrong: string[] = []

  for (const key of [
    'packages',
    'scopes',
    'worktrees',
    'ledger',
    'operator_skill',
  ] as const) {
    if (!existsSync(config[key])) {
      wrong.push(`"${key}": ${config[key]} does not exist`)
    }
  }

  if (holds(config.scratch, config.state)) {
    wrong.push('"state" is in the scratch folder, which a reboot can clear')
  }

  wrong.push(...transcriptFaults(config.transcripts))

  for (const [name, repo] of Object.entries(config.repos)) {
    if (!existsSync(`${repo.clone}/.git`)) {
      wrong.push(`"${name}": ${repo.clone} is not a git checkout`)
    }
  }

  return wrong
}

/** Returns each prompt text that holds an address with a password. */
export function secretFaults(config: Config): string[] {
  const texts: [string, string][] = TEXTS.map(key => [key, config[key]])

  for (const [name, repo] of Object.entries(config.repos)) {
    for (const key of REPO_TEXTS) {
      texts.push([`${name}.${key}`, repo[key]])
    }
  }

  return texts
    .filter(([, text]) => /:\/\/[^\s/:@]*:[^\s/@]+@/.test(text))
    .map(([key]) => `"${key}" holds an address with a password. Name the variable`)
}
