/** The squash message. Its rules are those of the operator skill. */
import type { Config, RepoInUse } from './config.ts'
import { firstLineWith, patternOf } from './pattern.ts'
import { hasText, textOfFile } from './pr-body.ts'
import type { Report } from './pr-report.ts'
import { lengthOf } from './pr-text.ts'
import { firstLine, linesOf } from './text.ts'

/** The longest squash message. */
const LIMIT = 600

const TOOL_TRAILER = /^co-authored-by: evilalt /i
const LIST_ITEM = /^\s*([-*]|[0-9]+\.) /

/** Returns a message without its empty lines and the trailer of the tools. */
export function messageText(file: string): string {
  return linesOf(file)
    .filter(line => line !== '' && !TOOL_TRAILER.test(line))
    .join('\n')
}

/** Returns the faults of the shape of a message. */
export function messageFaults(text: string): string[] {
  const lines = text.split('\n')
  const length = lengthOf(text)

  return [
    lines.length === 1 ? '' : 'the message is not one paragraph',
    length <= LIMIT ? '' : `the message has ${length} characters`,
    lines.some(line => LIST_ITEM.test(line)) ? 'the message is a list' : '',
  ].filter(Boolean)
}

/**
 * Returns the squash subject. A subject file replaces a title that is too long
 * with the number.
 */
function subjectOf(
  report: Report,
  file: string,
  title: string,
  number: string,
): string {
  if (!hasText(file)) {
    return `${title} (#${number})`
  }

  const shorter = textOfFile(file)

  if (shorter.includes(`#${number}`)) {
    report.fault('the subject file holds the number')
  }

  return `${firstLine(shorter)} (#${number})`
}

/** Prints the squash subject and the squash message with their faults. */
export function reportMessage(
  report: Report,
  config: Config,
  repo: RepoInUse,
  title: string,
  number: string,
): void {
  const place = `${repo.messages}/${number}`
  const subject = subjectOf(report, `${place}.subject`, title, number)
  const length = lengthOf(subject)
  report.say(`subject: ${subject}`)

  if (length > config.title_max) {
    report.fault(`the subject has ${length} characters`)
  }

  if (!hasText(`${place}.body`)) {
    report.fault(`no squash message at ${place}.body`)
    return
  }

  const file = textOfFile(`${place}.body`)
  const text = messageText(file)
  report.say(`message(${lengthOf(text)}): ${text}`)

  for (const fault of messageFaults(text)) {
    report.fault(fault)
  }

  if (firstLineWith(patternOf(config, 'attribution_re'), file) !== undefined) {
    report.fault('attribution in the message')
  }
}
