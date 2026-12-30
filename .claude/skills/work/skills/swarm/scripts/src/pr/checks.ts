/** The checks of a pull request, and the proof for checks that did not start. */
import { checkState, countChecks, newestChecks } from '@skills/common/checks'
import { linesOf } from '@skills/common/text'

import type { RepoInUse } from '#config'

import {
  accountName,
  checkRuns,
  commentsOf,
  neverStarted,
  runsFault,
  type CheckRun,
  type Comment,
  type PullRequest,
} from './github/index.ts'
import type { Report } from './report/index.ts'

/** Prints the checks and their faults. */
export async function reportChecks(
  report: Report,
  repo: RepoInUse,
  pull: PullRequest,
  number: string,
  localProof: boolean,
): Promise<void> {
  const counts = countChecks(pull.statusCheckRollup ?? [])
  const { ok, skipped, pending, red, total } = counts
  report.say(
    `checks: ok=${ok} skipped=${skipped} pending=${pending} red=${red} total=${total}`,
  )

  if (total < repo.min_checks) {
    report.fault(`${total} checks, and a full list has ${repo.min_checks}`)
  }

  if (pending > 0) {
    report.fault(`${pending} checks did not end`)
  }

  if (localProof) {
    await reportLocalProof(report, repo.gh, pull.headRefOid, number, red)
    return
  }

  if (red > 0) {
    report.fault('a check is red')
  }

  const why = await runsFault(repo.gh, pull.headRefOid, report.output)

  if (why !== '') {
    report.fault(why)
  }
}

/**
 * Returns the newest proof that an account wrote for a head, or an empty text.
 * GitHub gives the comments from old to new.
 */
export function proofText(
  comments: readonly Comment[],
  account: string,
  head: string,
): string {
  return comments
    .filter(comment => comment.user?.login === account)
    .map(comment => comment.body ?? '')
    .filter(body => body.startsWith(`LOCAL VERIFIED ${head}`))
    .at(-1) ?? ''
}

/** Tells if a proof has the line of a pass. */
export function provesPass(proof: string): boolean {
  return linesOf(proof).some(line => line.startsWith('RESULT: ALL PASS'))
}

/**
 * Each red check must be a job with no step, which GitHub did not start. A
 * newest proof of this account for the head must name it and have a pass.
 */
async function reportLocalProof(
  report: Report,
  gh: string,
  head: string,
  number: string,
  red: number,
): Promise<void> {
  const checks = await checkRuns(gh, head, report.output)

  if (checks === null) {
    report.fault('the checks are not known')
    return
  }

  const account = await accountName(report.output)

  if (account === null) {
    report.fault('the account is not known')
    return
  }

  const comments = await commentsOf(gh, number, report.output)
  const proof = proofText(comments, account, head)

  if (!provesPass(proof)) {
    report.fault('no comment LOCAL VERIFIED for this head with RESULT: ALL PASS')
  }

  const jobs = newestChecks(checks).filter(job => checkState(job) === 'red')

  for (const job of jobs) {
    await reportJob(report, gh, job, proof)
  }

  if (jobs.length !== red) {
    report.fault(`${red} checks are red, and ${jobs.length} of them are jobs`)
  }

  report.say(`local proof: ${jobs.length} jobs that GitHub did not start`)
}

async function reportJob(
  report: Report,
  gh: string,
  job: CheckRun,
  proof: string,
): Promise<void> {
  if (!await neverStarted(gh, job.id, report.output)) {
    report.fault(`${job.name} ran and ended with ${job.conclusion}`)
  }

  if (!proof.includes(`\`${job.name}\``)) {
    report.fault(`the comment does not name ${job.name}`)
  }
}
