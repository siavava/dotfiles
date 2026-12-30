/**
 * The rules of a squash commit: the subject is the title with the number of the
 * pull request, and the message is one short paragraph.
 */
import { hasText, textOfFile } from '../files/index.ts'
import { firstLine, lengthOf, linesOf } from '../text/index.ts'

/** The longest subject, with the number. */
export const SUBJECT_LIMIT = 72

/** The longest message. */
const MESSAGE_LIMIT = 600

const TOOL_TRAILER = /^co-authored-by: evilalt /i
const LIST_ITEM = /^\s*([-*]|[0-9]+\.) /

/** Returns the squash subject. A file with text replaces the title. */
export function squashSubject(
  file: string,
  title: string,
  number: string,
): string {
  const text = hasText(file) ? firstLine(textOfFile(file)) : title
  return `${text} (#${number})`
}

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
    length <= MESSAGE_LIMIT ? '' : `the message has ${length} characters`,
    lines.some(line => LIST_ITEM.test(line)) ? 'the message is a list' : '',
  ].filter(Boolean)
}
