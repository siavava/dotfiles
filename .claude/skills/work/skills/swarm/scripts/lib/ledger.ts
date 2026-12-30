/** The ledger of the operator. */
import { appendFileSync } from 'node:fs'

import type { Config } from './config.ts'
import { osErrorText } from './files.ts'
import { terminal, type Output } from './output.ts'

/** Returns a time as `YYYY-MM-DD HH:MM` in UTC. */
export function ledgerTime(time: Date): string {
  return time.toISOString().slice(0, 16).replace('T', ' ')
}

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
    appendFileSync(config.ledger, `- ${ledgerTime(new Date())} ${text}\n`)
    return true
  } catch (error) {
    output.warn(osErrorText(error, config.ledger))
    return false
  }
}
