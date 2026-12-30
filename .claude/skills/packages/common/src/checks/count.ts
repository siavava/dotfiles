/** The count of the checks of a pull request. */
import { newestChecks } from './newest.ts'
import { checkState, isSkipped, type CheckResult } from './state.ts'

/** How many checks came to each end. Each name counts one time. */
export interface CheckCounts {
  /** The green checks that did work. */
  ok: number
  /** The green checks that GitHub skipped, and the neutral ones. */
  skipped: number
  /** The checks that run or wait. */
  pending: number
  red: number
  total: number
}

/** Counts the newest result of each check. */
export function countChecks(checks: readonly CheckResult[]): CheckCounts {
  const newest = newestChecks(checks)
  const states = newest.map(checkState)
  const count = (state: string): number =>
    states.filter(item => item === state).length

  const skipped = newest.filter(isSkipped).length

  return {
    ok: count('green') - skipped,
    skipped,
    pending: count('pending'),
    red: count('red'),
    total: newest.length,
  }
}
