/** The commit message of a pull request that the train merges. */
import { hasText, textOfFile } from '@skills/common/files'
import {
  messageFaults,
  messageText,
  squashSubject,
  SUBJECT_LIMIT,
} from '@skills/common/squash'
import { lengthOf } from '@skills/common/text'

export function bodyFile(folder: string, number: string): string {
  return `${folder}/${number}.body`
}

/** The subject of the squash commit. <n>.subject replaces the title. */
export function subjectOf(
  folder: string,
  number: string,
  title: string,
): string {
  return squashSubject(`${folder}/${number}.subject`, title, number)
}

/** Says why the commit message of a pull request is unfit, or nothing. */
export function messageFault(
  folder: string,
  number: string,
  title: string,
): string | undefined {
  const file = bodyFile(folder, number)

  if (!hasText(file)) {
    return `no ${file}`
  }

  return subjectFault(subjectOf(folder, number, title))
    ?? messageFaults(messageText(textOfFile(file)))[0]
}

function subjectFault(subject: string): string | undefined {
  const length = lengthOf(subject)

  return length > SUBJECT_LIMIT
    ? `the subject has ${length} characters: ${subject}`
    : undefined
}
