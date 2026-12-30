/** The lines of the checks of a branch. */
import { terminal } from '@skills/common/output'

/** Prints one line for each check and keeps the result of all checks. */
export class Report {
  failed = false

  ok(text: string): void {
    terminal.say(`ok    ${text}`)
  }

  warn(text: string): void {
    terminal.say(`WARN  ${text}`)
  }

  fail(text: string): void {
    terminal.say(`FAIL  ${text}`)
    this.failed = true
  }

  /** Prints the lines that belong to a check, with spaces before them. */
  detail(lines: readonly string[]): void {
    lines.forEach(line => terminal.say(`        ${line}`))
  }
}
