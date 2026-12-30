/** The squash message. Its rules are those of the operator skill. */
import { hasText, textOfFile } from '@skills/common/files'
import { messageFaults, messageText, squashSubject } from '@skills/common/squash'
import { lengthOf } from '@skills/common/text'

import { firstLineWith, patternOf, type Config, type RepoInUse } from '#config'

import type { Report } from '../report/index.ts'

/** Prints the squash subject and the squash message with their faults. */
export function reportMessage(
  report: Report,
  config: Config,
  repo: RepoInUse,
  title: string,
  number: string,
): void {
  const place = `${repo.messages}/${number}`
  const shorter = `${place}.subject`
  const subject = squashSubject(shorter, title, number)
  const length = lengthOf(subject)

  if (textOfFile(shorter).includes(`#${number}`)) {
    report.fault('the subject file holds the number')
  }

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
