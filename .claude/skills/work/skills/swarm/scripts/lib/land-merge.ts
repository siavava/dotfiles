/** The squash merge of `land.ts` and the facts that allow it. */
import { nameOf, stopLanding, type Landing } from './land-call.ts'
import { terminal } from './output.ts'
import { askGh, chomp, run } from './run.ts'
import { sibling } from './sibling.ts'
import { tailLines } from './text.ts'

/** The exit code of `pr facts` when only `??` lines are left. */
const ONLY_QUESTIONS = 3

/** Seconds that GitHub has for the merge. */
const MERGE_SECONDS = 120

/** The lines of the answer to a merge that the script shows. */
const ANSWER_LINES = 3

/** Tells if a merge needs the words of the user and has none. */
export function needsWord(
  merge: 'ask' | 'green',
  { word, local }: Pick<Landing, 'word' | 'local'>,
): boolean {
  return word === '' && (merge !== 'green' || local)
}

/** Tells if the exit code of `pr facts` permits the merge. */
export function factsPermit(code: number, reason: string): boolean {
  return code === 0 || (code === ONLY_QUESTIONS && reason !== '')
}

/** Returns the lines of the facts that start a fault or a question. */
export function faultLines(facts: string): string[] {
  return facts.split('\n').filter(line => /^(!!|\?\?)/.test(line))
}

/** Tells if the facts are about this head. */
export function namesHead(facts: string, head: string): boolean {
  return facts.split('\n').some(line => line.endsWith(` head=${head}`))
}

/** Returns the subject that the merge check accepted, or an empty text. */
export function subjectIn(facts: string): string {
  const start = 'subject: '
  const line = facts.split('\n').find(text => text.startsWith(start)) ?? ''
  return line.slice(start.length)
}

/** Does the merge check and returns the subject of the squash commit. */
async function checkedSubject(landing: Landing): Promise<string> {
  const { repo, id, slug, head, local, reason } = landing
  const { code, stdout } = await run([
    ...sibling('pr'),
    'facts',
    ...(local ? ['--local'] : []),
    repo.name,
    id,
    slug,
  ])
  const facts = chomp(stdout)

  if (!factsPermit(code, reason)) {
    faultLines(facts).forEach(line => terminal.say(line))
    stopLanding(landing, 'the merge check did not pass')
  }

  if (!namesHead(facts, head)) {
    stopLanding(landing, 'the live head is not the one that you read')
  }

  const subject = subjectIn(facts)

  if (subject === '') {
    stopLanding(landing, 'the merge check gave no subject')
  }

  return subject
}

/** Merges the pull request at the head that the operator read. */
export async function mergeIt(landing: Landing): Promise<void> {
  const { repo, id, head } = landing

  if (needsWord(repo.merge, landing)) {
    stopLanding(
      landing,
      'this merge needs the word of the user: --word "<the user\'s words>"',
    )
  }

  const subject = await checkedSubject(landing)
  const answer = await askGh([
    'pr',
    'merge',
    id,
    '--repo',
    repo.gh,
    '--squash',
    '--match-head-commit',
    head,
    '--subject',
    subject,
    '--body-file',
    `${repo.messages}/${id}.body`,
  ], { seconds: MERGE_SECONDS, stderr: 'merge' })

  terminal.write(tailLines(answer.stdout, ANSWER_LINES))
}

/** The fields of a pull request after its merge. */
export interface MergeState {
  state: string
  /** The last head of the branch. */
  head: string
  /** The squash commit, or `-` for none. */
  squash: string
}

/** Reads the answer of GitHub. Another text gives empty fields. */
export function mergeStateIn(answer: string): MergeState {
  try {
    const { state, headRefOid, mergeCommit } = JSON.parse(answer)
    return {
      state: String(state),
      head: String(headRefOid),
      squash: mergeCommit?.oid ?? '-',
    }
  } catch {
    return { state: '', head: '', squash: '' }
  }
}

/** Stops when the pull request did not merge at the head that was read. */
export async function requireMerged(landing: Landing): Promise<string> {
  const { repo, id, head } = landing
  const { stdout } = await askGh([
    'pr',
    'view',
    id,
    '--repo',
    repo.gh,
    '--json',
    'state,headRefOid,mergeCommit',
  ])
  const live = mergeStateIn(stdout)

  if (live.state !== 'MERGED') {
    const state = live.state || 'not known'
    stopLanding(landing, `state ${state}. When it is merged, use --after`)
  }

  if (live.head !== head) {
    stopLanding(landing, `it merged at ${live.head}, and you read ${head}`)
  }

  terminal.say(`${nameOf(landing)} merged as ${live.squash.slice(0, 8)}, `
    + `branch head ${head.slice(0, 8)}`)
  return live.squash
}
