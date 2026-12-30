/** The workflow runs of GitHub on one commit. */
import { terminal, type Output } from './output.ts'
import { askGh } from './run.ts'
import { eachWith } from './text.ts'

/** The fields of a workflow run that the merge check reads. */
export interface WorkflowRun {
  id: number
  workflow_id: number
  event: string
  name: string | null
  status: string | null
  conclusion: string | null
}

/** Returns the newest run of each workflow and event, by its id. */
function newestIds(runs: readonly WorkflowRun[]): Set<number> {
  const newest = new Map<string, number>()

  for (const run of runs) {
    const key = JSON.stringify([run.workflow_id, run.event])
    newest.set(key, Math.max(run.id, newest.get(key) ?? run.id))
  }

  return new Set(newest.values())
}

/** Returns the names in a list, each with a space after it. */
function namesOf(runs: readonly WorkflowRun[]): string {
  return eachWith(runs.map(run => String(run.name)), ' ')
}

/**
 * Returns why the runs do not allow a merge, or an empty text. A run that did
 * not end counts even when a newer one replaced it. A red one counts only when
 * it is the newest of its workflow and event.
 */
export function faultOfRuns(runs: readonly WorkflowRun[]): string {
  const open = runs.filter(run => run.status !== 'completed')

  if (open.length > 0) {
    return `a workflow run did not end: ${namesOf(open)}`
  }

  const newest = newestIds(runs)
  const passed = ['success', 'skipped', 'neutral']
  // A run with the word "true" in its name also counts when it is not the
  // newest. It can only stop a merge.
  const red = runs
    .filter(run => newest.has(run.id) || ` ${run.name}`.includes(' true '))
    .filter(run => !passed.includes(run.conclusion ?? ''))

  return red.length > 0 ? `a workflow run is red: ${namesOf(red)}` : ''
}

/** Returns the runs in an answer of GitHub, or null for another answer. */
function runsIn(answer: string): WorkflowRun[] | null {
  try {
    const { workflow_runs: runs } = JSON.parse(answer)
    return Array.isArray(runs) ? runs : null
  } catch {
    return null
  }
}

/**
 * Returns why the workflow runs on a head do not allow a merge, or an empty
 * text. The list of checks does not show a job that still waits for another
 * job, so all listed checks can be green before the last jobs start. The error
 * text of gh goes to `errors`.
 */
export async function runsFault(
  gh: string,
  head: string,
  errors: Output = terminal,
): Promise<string> {
  const { code, stdout } = await askGh(
    ['api', `repos/${gh}/actions/runs?head_sha=${head}&per_page=100`],
    { stderr: errors },
  )
  const runs = code === 0 ? runsIn(stdout) : null

  return runs ? faultOfRuns(runs) : 'no answer about the workflow runs'
}
