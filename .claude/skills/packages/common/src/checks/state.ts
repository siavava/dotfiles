/**
 * The one rule for the state of a check. All scripts use it.
 *
 * - green: a check run with the conclusion `success`, `skipped` or `neutral`,
 *   or a commit status with the state `success`
 * - red: a check run with another conclusion, also with one that is not known,
 *   or a commit status with the state `failure` or `error`
 * - pending: all others
 *
 * The name of a check never decides. `newest.ts` has the rule for more than one
 * result of the same name.
 */

export type CheckState = 'green' | 'red' | 'pending'

/**
 * A result of a check, as `statusCheckRollup` or the REST API of GitHub gives
 * it. A check run has a name and, after its end, a conclusion. A commit status
 * has a context and a state.
 */
export interface CheckResult {
  name?: string | null
  context?: string | null
  /** The step of a check run: `QUEUED`, `IN_PROGRESS`, `COMPLETED`, … */
  status?: string | null
  conclusion?: string | null
  state?: string | null
  /** The start in `statusCheckRollup`. */
  startedAt?: string | null
  /** The start in the REST API. */
  started_at?: string | null
}

const GREEN_ENDS = ['SUCCESS', 'SKIPPED', 'NEUTRAL']
const RED_STATES = ['FAILURE', 'ERROR']

/** Returns the word of GitHub for the end of a check, or an empty text. */
function endOf(check: CheckResult): string {
  return (check.conclusion ?? check.state ?? '').toUpperCase()
}

/** Returns the state of one result. */
export function checkState(check: CheckResult): CheckState {
  const end = endOf(check)

  // An empty conclusion is a check run that did not end.
  if (typeof check.conclusion === 'string') {
    return end === '' ? 'pending' : GREEN_ENDS.includes(end) ? 'green' : 'red'
  }

  if (end === 'SUCCESS') {
    return 'green'
  }

  return RED_STATES.includes(end) ? 'red' : 'pending'
}

/** Tells if a check passed with no work: GitHub skipped it, or it is neutral. */
export function isSkipped(check: CheckResult): boolean {
  return checkState(check) === 'green' && endOf(check) !== 'SUCCESS'
}

/** Returns the word that GitHub gives for a check, for a message. */
export function checkLabel(check: CheckResult): string {
  return endOf(check) || (check.status ?? '').toUpperCase() || 'PENDING'
}
