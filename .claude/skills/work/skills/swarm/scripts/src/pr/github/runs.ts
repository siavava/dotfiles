/** The workflow runs of GitHub on one commit. */
import { checkState } from '@skills/common/checks'
import { terminal, type Output } from '@skills/common/output'
import { ghObject, orNull } from '@skills/common/process'
import { eachWith } from '@skills/common/text'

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
  const open = runs.filter(run => checkState(run) === 'pending')

  if (open.length > 0) {
    return `a workflow run did not end: ${namesOf(open)}`
  }

  const newest = newestIds(runs)
  const red = runs
    .filter(run => newest.has(run.id))
    .filter(run => checkState(run) === 'red')

  return red.length > 0 ? `a workflow run is red: ${namesOf(red)}` : ''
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
  const answer = await orNull(ghObject<{ workflow_runs?: WorkflowRun[] }>(
    ['api', `repos/${gh}/actions/runs?head_sha=${head}&per_page=100`],
    { stderr: errors },
  ))
  const runs = answer?.workflow_runs

  return Array.isArray(runs) ? faultOfRuns(runs) : 'no answer about the workflow runs'
}
