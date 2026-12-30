/** The questions and the requests to GitHub for one pull request. */
import { askGh, ghObject, mustAskGh } from '@skills/common/process'

import { log, stop } from './log.ts'
import { STATE_FIELDS, stateOf, type PullState } from './state.ts'

/** Seconds that GitHub has for a merge. */
const MERGE_SECONDS = 120

/** Reads the state of a pull request and of its required checks. */
export async function readState(
  number: string,
  required: readonly string[],
): Promise<PullState> {
  const answer = await ghObject(['pr', 'view', number, '--json', STATE_FIELDS])
  return stateOf(answer, required)
}

export async function askForRebase(number: string, head: string): Promise<void> {
  log(`PR ${number} conflicting at ${head}; asking dependabot to rebase`)
  await mustAskGh(
    ['pr', 'comment', number, '--body', '@dependabot rebase'],
    { stdout: 'drop' },
  )
}

/** Merges a pull request, and tells if GitHub accepted the merge. */
export async function squash(
  number: string,
  subject: string,
  trailer: string,
): Promise<boolean> {
  const message = ['--subject', subject, '--body', trailer]
  const { code } = await askGh(
    ['pr', 'merge', number, '--squash', ...message],
    { seconds: MERGE_SECONDS, stdout: 'inherit' },
  )

  if (code === 0) {
    log(`merged ${number}`)
  }

  return code === 0
}

/** Makes sure that GitHub shows the merge. Returns the exit code. */
export async function checkMerged(number: string): Promise<number> {
  const { state } = await ghObject(['pr', 'view', number, '--json', 'state'])
  return state === 'MERGED' ? 0 : stop(`PR ${number} not merged`)
}
