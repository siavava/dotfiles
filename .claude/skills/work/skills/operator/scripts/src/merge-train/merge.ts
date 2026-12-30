/** The merge of one pull request in the train. */
import { closeSync, openSync, readFileSync } from 'node:fs'

import { reasonOf } from '@skills/common/files'
import type { JsonFields } from '@skills/common/json'
import { Stop, terminal } from '@skills/common/output'
import { askGh, GhFault, ghObject } from '@skills/common/process'
import { chomp, linesOf, tailLines } from '@skills/common/text'

import { bodyFile, messageFault, subjectOf } from './message.ts'
import { readState, type PullRequestState } from './state.ts'

/** Seconds that GitHub has for a merge. */
const MERGE_SECONDS = 120

export interface TrainSettings {
  repo: string
  minChecks: number
  waitSeconds: number
  logFolder: string
  messageFolder: string
  /** The only base branch that a pull request can have. */
  base: string
  allowBehind: boolean
  pollSeconds: number
  settleSeconds: number
}

/** Merges one pull request, or stops the train and says why. */
export async function mergeOne(
  number: string,
  settings: TrainSettings,
): Promise<void> {
  try {
    await mergeSteps(number, settings)
  } catch (error) {
    if (error instanceof GhFault) {
      throw stop(9, number, error.message)
    }

    throw error
  }
}

async function mergeSteps(
  number: string,
  settings: TrainSettings,
): Promise<void> {
  const pr = await waitForGreen(number, settings)

  if (pr === undefined) {
    terminal.say(`#${number} already merged`)

    return
  }

  terminal.say(`#${number} green on ${pr.sha.slice(0, 8)}: ${pr.checks}`)
  await checkBase(number, pr.sha, settings)

  const { messageFolder } = settings
  const fault = messageFault(messageFolder, number, pr.title)

  if (fault !== undefined) {
    throw stop(5, number, `commit message: ${fault}`)
  }

  const subject = subjectOf(messageFolder, number, pr.title)
  const code = await squash(number, pr.sha, subject, settings)
  const commit = await checkMerged(number, code, settings)
  await showAttribution(number, commit, settings.repo)
  await Bun.sleep(settings.settleSeconds * 1000)
}

/** Returns the stop of the train. The operator reads its reason on stdout. */
function stop(code: number, number: string, reason: string): Stop {
  return new Stop(code, `#${number} STOP: ${reason}`)
}

/** Polls until each check is green. Returns nothing for a merged one. */
async function waitForGreen(
  number: string,
  settings: TrainSettings,
): Promise<PullRequestState | undefined> {
  const deadline = wholeSeconds() + settings.waitSeconds

  while (true) {
    const pr = await readState(number, settings.repo)

    if (pr.state === 'MERGED') {
      return undefined
    }

    if (pr.state === 'CLOSED') {
      throw stop(8, number, 'the pull request is closed')
    }

    checkNotBlocked(number, pr)

    if (isReady(pr, settings.minChecks)) {
      return pr
    }

    if (wholeSeconds() >= deadline) {
      throw stop(
        3,
        number,
        `timed out; checks: ${pr.checks}; mergeable: ${pr.mergeable}`,
      )
    }

    await Bun.sleep(settings.pollSeconds * 1000)
  }
}

function wholeSeconds(): number {
  return Math.floor(Date.now() / 1000)
}

function checkNotBlocked(number: string, pr: PullRequestState): void {
  if (pr.counts.red > 0) {
    throw stop(
      1,
      number,
      `a check is red on ${pr.sha.slice(0, 8)}: ${pr.checks}`,
    )
  }

  if (pr.mergeable === 'CONFLICTING') {
    throw stop(2, number, 'conflicts with the base')
  }
}

function isReady(pr: PullRequestState, minChecks: number): boolean {
  const { pending, total } = pr.counts

  return pending === 0 && total >= minChecks && pr.mergeable === 'MERGEABLE'
}

/**
 * Checks the base branch and that the head has its newest commits.
 *
 * A stacked PR merged into its base branch never reaches main, and a later
 * force-push of that base loses it. Green checks on a head that lacks the
 * base's newest commits say nothing about the merged tree.
 */
async function checkBase(
  number: string,
  sha: string,
  settings: TrainSettings,
): Promise<void> {
  const { repo } = settings
  const base = await viewPullRequest(
    number,
    repo,
    'baseRefName',
    answer => answer.baseRefName,
  )

  if (base !== settings.base) {
    throw stop(7, number, `base is ${base}, not ${settings.base}`)
  }

  const behind = await askText(
    ['api', `repos/${repo}/compare/${base}...${sha}`],
    answer => answer.behind_by,
  )

  if (behind !== '0' && !settings.allowBehind) {
    throw stop(
      6,
      number,
      `head is ${behind} commit(s) behind ${base}; rebase and rerun CI`,
    )
  }
}

/** Reads one value from an answer. A null value gives an empty text. */
async function askText(
  args: readonly string[],
  read: (answer: JsonFields) => unknown,
): Promise<string> {
  return chomp(String(read(await ghObject(args)) ?? ''))
}

function viewPullRequest(
  number: string,
  repo: string,
  fields: string,
  read: (answer: JsonFields) => unknown,
): Promise<string> {
  const args = ['pr', 'view', number, '--repo', repo, '--json', fields]

  return askText(args, read)
}

function logFile(number: string, settings: TrainSettings): string {
  return `${settings.logFolder}/merge-${number}.log`
}

/** Merges the exact head commit and returns the exit code of gh. */
async function squash(
  number: string,
  sha: string,
  subject: string,
  settings: TrainSettings,
): Promise<number> {
  const path = logFile(number, settings)
  let log: number

  try {
    log = openSync(path, 'w')
  } catch (error) {
    terminal.warn(`${path}: ${reasonOf(error)}`)
    return 1
  }

  const { code } = await askGh(
    [
      'pr',
      'merge',
      number,
      '--repo',
      settings.repo,
      '--squash',
      '--match-head-commit',
      sha,
      '--subject',
      subject,
      '--body-file',
      bodyFile(settings.messageFolder, number),
    ],
    { seconds: MERGE_SECONDS, stdout: log, stderr: log },
  )
  closeSync(log)

  return code
}

/** Checks on GitHub that the merge happened, and returns its commit. */
async function checkMerged(
  number: string,
  code: number,
  settings: TrainSettings,
): Promise<string> {
  const merged = await askMerged(number, code, settings)
  terminal.say(`#${number} merge exit ${code} -> ${merged}`)

  if (!merged.startsWith('MERGED')) {
    const end = lastLines(logFile(number, settings), 2)
    throw stop(4, number, `not merged: ${end}`)
  }

  return merged.replace(/^MERGED /, '')
}

/** A fault here leaves it open if the merge happened, and must say so. */
async function askMerged(
  number: string,
  code: number,
  settings: TrainSettings,
): Promise<string> {
  try {
    return await viewPullRequest(
      number,
      settings.repo,
      'state,mergeCommit',
      mergeResult,
    )
  } catch (error) {
    if (error instanceof GhFault) {
      const text = `merge exit ${code}, result not known: ${error.message}`
      throw new GhFault(text)
    }

    throw error
  }
}

/** "<state> <commit>", with no commit before the merge. */
function mergeResult(answer: JsonFields): string {
  const commit = answer.mergeCommit as JsonFields | null | undefined

  return `${answer.state ?? ''} ${commit?.oid ?? ''}`
}

function lastLines(path: string, count: number): string {
  try {
    return chomp(tailLines(readFileSync(path, 'utf8'), count))
  } catch (error) {
    terminal.warn(`${path}: ${reasonOf(error)}`)
    return ''
  }
}

async function showAttribution(
  number: string,
  commit: string,
  repo: string,
): Promise<void> {
  const message = await askText(
    ['api', `repos/${repo}/commits/${commit}`],
    answer => (answer.commit as JsonFields | undefined)?.message,
  )
  const count = attributionLines(message)
  terminal.say(`#${number} message attribution lines: ${count}`)
}

export function attributionLines(message: string): number {
  return linesOf(message)
    .filter(line => /co-authored-by|generated with/i.test(line))
    .length
}
