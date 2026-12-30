/** What the pull request script asks GitHub, and the shapes of the answers. */
import type { Output } from './output.ts'
import { askGh } from './run.ts'

/** One entry of `statusCheckRollup`: a check run or a commit status. */
export interface RollupEntry {
  conclusion?: string | null
  state?: string | null
}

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
  statusCheckRollup: RollupEntry[] | null
}

/** One open pull request of `gh pr list`, with the fields that `watch` reads. */
export interface OpenPullRequest {
  number: number
  headRefName: string
  headRefOid: string
  isDraft: boolean
  mergeable: string
  body: string | null
  statusCheckRollup: RollupEntry[] | null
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

/** Returns the place after the JSON value that starts at a bracket. */
function endOfDocument(text: string, start: number): number {
  const marks = /"(?:[^"\\]|\\[\s\S])*"|[[\]{}]/g
  marks.lastIndex = start
  let depth = 0

  for (let found = marks.exec(text); found; found = marks.exec(text)) {
    const [mark] = found

    if (mark === '[' || mark === '{') {
      depth++
    } else if (mark === ']' || mark === '}') {
      depth--
    }

    if (depth === 0) {
      return marks.lastIndex
    }
  }

  return text.length
}

/**
 * Returns the objects and lists of a text that holds them one after the other.
 * `gh api --paginate` prints the pages of an object in this way. Throws a
 * `SyntaxError` for another text.
 */
export function jsonDocuments(text: string): unknown[] {
  const documents: unknown[] = []
  let rest = text.trim()

  while (rest !== '') {
    const end = endOfDocument(rest, 0)
    documents.push(JSON.parse(rest.slice(0, end)))
    rest = rest.slice(end).trimStart()
  }

  return documents
}

/**
 * Asks gh and returns the JSON documents of its answer, or null when it gave
 * no good answer. The error text of gh goes to `errors`.
 */
async function askJson(
  args: readonly string[],
  errors: Output | 'drop',
): Promise<unknown[] | null> {
  const { code, stdout } = await askGh(args, { stderr: errors })

  if (code !== 0) {
    return null
  }

  try {
    return jsonDocuments(stdout)
  } catch {
    return null
  }
}

/** Returns the one document of an answer, or null for none. */
async function askOne<Answer>(
  args: readonly string[],
  errors: Output | 'drop',
): Promise<Answer | null> {
  const documents = await askJson(args, errors)
  return (documents?.[0] ?? null) as Answer | null
}

/** Returns one pull request, or null for no answer. */
export function viewPullRequest(
  gh: string,
  number: string,
  errors: Output,
): Promise<PullRequest | null> {
  return askOne(
    ['pr', 'view', number, '--repo', gh, '--json', VIEW_FIELDS],
    errors,
  )
}

/** Returns the open pull requests for `watch`, or null for no answer. */
export function listForWatch(
  gh: string,
  errors: Output,
): Promise<OpenPullRequest[] | null> {
  return listOpen(gh, ['--json', WATCH_FIELDS], errors)
}

/** Returns the head of each open pull request, or null for no answer. */
export function openHeads(
  gh: string,
  errors: Output | 'drop',
): Promise<OpenHead[] | null> {
  return listOpen(gh, ['--json', 'number,headRefOid'], errors)
}

/** Returns the open pull requests for `ci`, or null for no answer. */
export function listForCi(
  gh: string,
  errors: Output,
): Promise<ListedPullRequest[] | null> {
  return listOpen(gh, ['--json', 'number,headRefName,headRefOid,mergeable'], errors)
}

function listOpen<Row>(
  gh: string,
  options: readonly string[],
  errors: Output | 'drop',
): Promise<Row[] | null> {
  return askOne(['pr', 'list', '--repo', gh, '--state', 'open', '--limit', LIST_LIMIT, ...options], errors)
}

/** Returns all check runs of a commit, or null for no answer. */
export async function checkRuns(
  gh: string,
  head: string,
  errors: Output,
): Promise<CheckRun[] | null> {
  const pages = await askJson(
    ['api', `repos/${gh}/commits/${head}/check-runs?per_page=100`, '--paginate'],
    errors,
  ) as { check_runs?: CheckRun[] }[] | null

  if (!pages?.every(page => Array.isArray(page.check_runs))) {
    return null
  }

  return pages.flatMap(page => page.check_runs!)
}

/** Returns the name of the account of gh, or null for no answer. */
export async function accountName(errors: Output): Promise<string | null> {
  const user = await askOne<{ login: string }>(['api', 'user'], errors)
  return user?.login ?? null
}

/** Returns the comments of a pull request, and none for no answer. */
export async function commentsOf(
  gh: string,
  number: string,
  errors: Output,
): Promise<Comment[]> {
  const pages = await askJson(
    ['api', `repos/${gh}/issues/${number}/comments?per_page=100`, '--paginate'],
    errors,
  )

  // gh joins the pages of a list, and an old gh prints one list for each page.
  return (pages ?? []).flat() as Comment[]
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
  const answer = await askOne<{ steps?: unknown[] | null }>(
    ['api', `repos/${gh}/actions/jobs/${job}`],
    errors,
  )

  return answer !== null && (answer.steps?.length ?? 0) === 0
}
