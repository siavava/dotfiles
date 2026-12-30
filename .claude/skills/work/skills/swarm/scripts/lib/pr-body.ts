/** The title, the labels and the body of a pull request. */
import { readFileSync, statSync } from 'node:fs'

import { wordsOf, type Config, type RepoInUse } from './config.ts'
import { firstLineWith, matchAround, patternOf, toRegExp } from './pattern.ts'
import type { PullRequest } from './pr-github.ts'
import type { Report } from './pr-report.ts'
import { lengthOf } from './pr-text.ts'
import { firstLine } from './text.ts'
import { waitFirst, waitLower } from './wait-text.ts'

/** The characters that a fault shows on each side of a match. */
const AROUND = 40

const WAIT_LABEL = /(do|not)[-_ ]*(not|to)?[-_ ]*merge|on[-_ ]hold|blocked/i

/** Returns the text of a file, or an empty text when it does not exist. */
export function textOfFile(path: string): string {
  return hasText(path) ? readFileSync(path, 'utf8') : ''
}

/** Tells if a file exists and is not empty. */
export function hasText(path: string): boolean {
  try {
    const stats = statSync(path)
    return stats.isFile() && stats.size > 0
  } catch {
    return false
  }
}

/** Prints the head and the title, and the faults of the pull request itself. */
export function reportHead(
  report: Report,
  config: Config,
  repo: RepoInUse,
  pull: PullRequest,
  number: string,
  slug: string,
): void {
  const { headRefOid: head, headRefName: branch, state, title } = pull
  report.say(`== ${repo.name}#${number} ${branch} ${pull.mergeStateStatus} head=${head}`)
  report.say(`title(${lengthOf(title)}): ${title}`)

  if (state !== 'OPEN') {
    report.fault(`state ${state}`)
  }

  if (branch !== slug) {
    report.fault(`the branch is not ${slug}`)
  }

  if (pull.baseRefName !== repo.base) {
    report.fault(`base ${pull.baseRefName}`)
  }

  if (pull.mergeable === 'CONFLICTING') {
    report.fault('GitHub reports a conflict')
  }

  if (firstLineWith(patternOf(config, 'title_re'), title) === undefined) {
    report.fault('the title is not in the commit style')
  }
}

/** Tells if the labels, joined with spaces, ask to wait. */
export function labelsAskToWait(labels: string): boolean {
  return WAIT_LABEL.test(labels)
}

/**
 * Tells if a body has a section. A name with a sign of an expression is an
 * expression. A body never has a section whose name is no valid one.
 */
export function hasSection(body: string, section: string): boolean {
  try {
    return firstLineWith(toRegExp(`^## ${section}`), body) !== undefined
  } catch {
    return false
  }
}

/** Prints the labels, and the faults of the labels and the body. */
export function reportBody(
  report: Report,
  config: Config,
  repo: RepoInUse,
  pull: PullRequest,
  number: string,
): void {
  reportWaits(report, config, pull.body)
  reportLabels(report, pull)

  const waits = `${repo.messages}/${number}.waits`

  if (hasText(waits)) {
    report.fault(`the closer waits for: ${firstLine(textOfFile(waits))} (${waits})`)
  }

  reportText(report, config, pull.body ?? 'null')
}

function reportWaits(
  report: Report,
  config: Config,
  body: string | null,
): void {
  const hold = patternOf(config, 'hold_re')
  const first = waitFirst(body, hold)
  const lower = waitLower(body, hold)

  if (first !== '') {
    report.fault(`the body asks to wait: ${first}`)
  }

  if (lower !== '') {
    report.look(`can be a request to wait: ${lower}`)
  }
}

function reportLabels(report: Report, pull: PullRequest): void {
  const labels = (pull.labels ?? []).map(label => label.name ?? '').join(' ')
  report.say(`labels: ${labels || 'none'}`)

  if (labelsAskToWait(labels)) {
    report.fault('a label asks to wait')
  }
}

/** Prints the faults of the words and the sections of a body. */
function reportText(report: Report, config: Config, body: string): void {
  if (firstLineWith(patternOf(config, 'attribution_re'), body) !== undefined) {
    report.fault('attribution in the body')
  }

  const asked = matchAround(patternOf(config, 'narration_re'), body, AROUND)

  if (asked !== '') {
    report.fault(`the body tells who asked: ${asked}`)
  }

  for (const section of wordsOf(config.sections)) {
    if (!hasSection(body, section)) {
      report.fault(`the body has no section ${section}`)
    }
  }
}
