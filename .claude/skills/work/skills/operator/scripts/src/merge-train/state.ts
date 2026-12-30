/** The state of a pull request before its merge. */
import {
  checkLabel,
  countChecks,
  newestChecks,
  type CheckCounts,
  type CheckResult,
} from '@skills/common/checks'
import type { JsonFields } from '@skills/common/json'
import { ghObject } from '@skills/common/process'

const FIELDS = 'headRefOid,mergeable,state,title,statusCheckRollup'

const ESCAPES: Record<string, string> = {
  '\t': '\\t',
  '\n': '\\n',
  '\r': '\\r',
}

export interface PullRequestState {
  sha: string
  mergeable: string
  state: string
  title: string
  /** The newest result of each check, with commas, for a message. */
  checks: string
  counts: CheckCounts
}

/** Asks GitHub for a pull request. */
export async function readState(
  number: string,
  repo: string,
): Promise<PullRequestState> {
  const args = ['pr', 'view', number, '--repo', repo, '--json', FIELDS]
  return stateOf(await ghObject(args))
}

/**
 * Reads the answer of GitHub. An answer without a list of checks says nothing
 * about the pull request, so each field is empty.
 */
export function stateOf(answer: JsonFields): PullRequestState {
  const known = Array.isArray(answer.statusCheckRollup)
  const checks = known ? answer.statusCheckRollup as CheckResult[] : []
  const field = (name: string) => known ? oneLine(answer[name]) : ''

  return {
    sha: field('headRefOid'),
    mergeable: field('mergeable'),
    state: field('state'),
    title: field('title'),
    checks: newestChecks(checks).map(checkLabel).join(','),
    counts: countChecks(checks),
  }
}

/** Writes a tab and a line end as text, to keep one line. */
function oneLine(value: unknown): string {
  return String(value ?? '')
    .replace(/[\t\n\r]/g, character => ESCAPES[character] ?? character)
}
