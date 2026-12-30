/** The ledger of the operator. */
import { appendFileSync } from 'node:fs'

import { osErrorText } from '@skills/common/files'
import { terminal, type Output } from '@skills/common/output'
import { utcMinute } from '@skills/common/text'

import type { Config } from '#config'

/**
 * Adds one line to the ledger, with the UTC time of this machine. Returns
 * false after it prints the error when the file does not take the line.
 */
export function logLine(
  config: Pick<Config, 'ledger'>,
  text: string,
  output: Output = terminal,
): boolean {
  try {
    appendFileSync(config.ledger, `- ${utcMinute()} ${text}\n`)
    return true
  } catch (error) {
    output.warn(osErrorText(error, config.ledger))
    return false
  }
}
