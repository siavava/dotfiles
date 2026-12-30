/** The state of a pull request, with the checks that must pass. */
import {
  checkLabel,
  checkName,
  checkState,
  newestChecks,
  type CheckResult,
  type CheckState,
} from '@skills/common/checks'
import type { JsonFields } from '@skills/common/json'

/** The fields of a pull request that `stateOf` reads. */
export const STATE_FIELDS = 'state,mergeable,headRefOid,statusCheckRollup'

/** A required check. */
export interface Required {
  name: string
  /** The word of GitHub, or "NOT FOUND" for a check without a result. */
  result: string
  state: CheckState
}

export interface PullState {
  state: string
  mergeable: string
  head: string
  /** The newest result of each required check. */
  checks: Required[]
}

/** Reads the answer of GitHub. An absent list of checks is an empty list. */
export function stateOf(
  answer: JsonFields,
  required: readonly string[],
): PullState {
  const { state, mergeable, headRefOid, statusCheckRollup } = answer
  const newest = newestChecks((statusCheckRollup ?? []) as CheckResult[])

  return {
    state: String(state),
    mergeable: String(mergeable),
    head: String(headRefOid).slice(0, 8),
    checks: required.map(name => {
      return requiredCheck(name, newest.find(one => checkName(one) === name))
    }),
  }
}

/** A check without a result is pending, because it can still start. */
function requiredCheck(name: string, found?: CheckResult): Required {
  return found === undefined
    ? { name, result: 'NOT FOUND', state: 'pending' }
    : { name, result: checkLabel(found), state: checkState(found) }
}

/** True if a required check ended and did not pass. */
export function isRed(checks: readonly Required[]): boolean {
  return checks.some(check => check.state === 'red')
}

/** True if each required check passed. */
export function isGreen(checks: readonly Required[]): boolean {
  return checks.every(check => check.state === 'green')
}

export function describe(checks: readonly Required[]): string {
  return checks.map(({ name, result }) => `${name}=${result}`).join(', ')
}
