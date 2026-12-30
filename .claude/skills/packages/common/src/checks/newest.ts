/**
 * The newest result of each check. A rerun adds a result with the same name,
 * and only the newest one counts.
 */
import { checkState, type CheckResult, type CheckState } from './state.ts'

/** The place of a state among results with the same start. The worst is last. */
const SEVERITY: Record<CheckState, number> = { green: 0, pending: 1, red: 2 }

/** The start of a check that waits: later than each time. */
const NOT_STARTED = '9999'

/** Returns the name of a check run or the context of a commit status. */
export function checkName(check: CheckResult): string | null {
  return check.name ?? check.context ?? null
}

/** GitHub gives the year 1 to a check that waits for its start. */
function startOf(check: CheckResult): string {
  const start = check.startedAt ?? check.started_at ?? ''
  const waits = checkState(check) === 'pending' && !/^[1-9]/.test(start)
  return waits ? NOT_STARTED : start
}

/** Tells if a result replaces another one of the same name. */
function isNewer(one: CheckResult, other: CheckResult): boolean {
  const [start, before] = [startOf(one), startOf(other)]

  return start === before
    ? SEVERITY[checkState(one)] > SEVERITY[checkState(other)]
    : start > before
}

/**
 * Returns one result for each name, in the order of the names in the list. Of
 * results with the same start the worst one counts. A result with no name
 * stands alone.
 */
export function newestChecks<Check extends CheckResult>(
  checks: readonly Check[],
): Check[] {
  const newest = new Map<unknown, Check>()

  for (const check of checks) {
    const key = checkName(check) ?? check
    const other = newest.get(key)

    if (other === undefined || isNewer(check, other)) {
      newest.set(key, check)
    }
  }

  return [...newest.values()]
}
