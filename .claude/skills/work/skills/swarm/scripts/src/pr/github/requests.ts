/** What the pull request script asks GitHub, and the shapes of the answers. */
import type { CheckResult } from '@skills/common/checks'
import type { Output } from '@skills/common/output'
import { ghList, ghObject, ghPages, orNull } from '@skills/common/process'

/** The fields of `gh pr view` that `facts` reads. */
export interface PullRequest {
  headRefOid: string
  headRefName: string
  baseRefName: string
  title: string
  labels: { name: string | null }[] | null
  body: string | null
  mergeable: string
  mergeStateStatus: string
  state: string
  statusCheckRollup: CheckResult[] | null
}

/** One open pull request of `gh pr list`, with the fields that `watch` reads. */
export interface OpenPullRequest {
  number: number
  headRefName: string
  headRefOid: string
  isDraft: boolean
  mergeable: string
  body: string | null
  statusCheckRollup: CheckResult[] | null
}

/** One open pull request, with the fields that `ci` reads. */
export type ListedPullRequest = Pick<
  OpenPullRequest,
  'number' | 'headRefName' | 'headRefOid' | 'mergeable'
>

/** The number and the head of an open pull request. */
export type OpenHead = Pick<OpenPullRequest, 'number' | 'headRefOid'>

/** A check run of a commit. For an Actions job its id is that of the job. */
export interface CheckRun {
  id: number
  name: string
  status: string | null
  conclusion: string | null
  /** Null for a check that waits. */
  started_at?: string | null
}

/** A comment of a pull request. */
export interface Comment {
  body: string | null
  user: { login: string } | null
}

const VIEW_FIELDS = 'headRefOid,headRefName,baseRefName,title,labels,body,'
  + 'mergeable,mergeStateStatus,state,statusCheckRollup'
const WATCH_FIELDS = 'number,headRefName,headRefOid,isDraft,mergeable,body,'
  + 'statusCheckRollup'

/** The most open pull requests in a list. With no limit gh gives only 30. */
const LIST_LIMIT = '100'

/** Returns one pull request, or null for no answer. */
export function viewPullRequest(
  gh: string,
  number: string,
  errors: Output,
): Promise<PullRequest | null> {
  return orNull(ghObject(
    ['pr', 'view', number, '--repo', gh, '--json', VIEW_FIELDS],
    { stderr: errors },
  ))
}

/** Returns the open pull requests for `watch`, or null for no answer. */
export function listForWatch(
  gh: string,
  errors: Output,
): Promise<OpenPullRequest[] | null> {
  return listOpen(gh, WATCH_FIELDS, errors)
}

/** Returns the head of each open pull request, or null for no answer. */
export function openHeads(
  gh: string,
  errors: Output | 'drop',
): Promise<OpenHead[] | null> {
  return listOpen(gh, 'number,headRefOid', errors)
}

/** Returns the open pull requests for `ci`, or null for no answer. */
export function listForCi(
  gh: string,
  errors: Output,
): Promise<ListedPullRequest[] | null> {
  return listOpen(gh, 'number,headRefName,headRefOid,mergeable', errors)
}

function listOpen<Row>(
  gh: string,
  fields: string,
  errors: Output | 'drop',
): Promise<Row[] | null> {
  return orNull(ghList<Row>([
    'pr',
    'list',
    '--repo',
    gh,
    '--state',
    'open',
    '--limit',
    LIST_LIMIT,
    '--json',
    fields,
  ], { stderr: errors }))
}

/** Returns all check runs of a commit, or null for no answer. */
export async function checkRuns(
  gh: string,
  head: string,
  errors: Output,
): Promise<CheckRun[] | null> {
  const pages = await orNull(ghPages<{ check_runs?: CheckRun[] }>(
    ['api', `repos/${gh}/commits/${head}/check-runs?per_page=100`, '--paginate'],
    { stderr: errors },
  ))

  if (!pages?.every(page => Array.isArray(page.check_runs))) {
    return null
  }

  return pages.flatMap(page => page.check_runs!)
}

/** Returns the name of the account of gh, or null for no answer. */
export async function accountName(errors: Output): Promise<string | null> {
  const user = await orNull(ghObject<{ login: string }>(
    ['api', 'user'],
    { stderr: errors },
  ))
  return user?.login ?? null
}

/** Returns the comments of a pull request, and none for no answer. */
export async function commentsOf(
  gh: string,
  number: string,
  errors: Output,
): Promise<Comment[]> {
  const comments = await orNull(ghList<Comment>(
    ['api', `repos/${gh}/issues/${number}/comments?per_page=100`, '--paginate'],
    { stderr: errors },
  ))
  return comments ?? []
}

/**
 * Tells if GitHub did not start a job: the job has no step. No answer counts
 * as a job that ran.
 */
export async function neverStarted(
  gh: string,
  job: number,
  errors: Output | 'drop',
): Promise<boolean> {
  const answer = await orNull(ghObject<{ steps?: unknown[] | null }>(
    ['api', `repos/${gh}/actions/jobs/${job}`],
    { stderr: errors },
  ))

  return answer !== null && (answer.steps?.length ?? 0) === 0
}
