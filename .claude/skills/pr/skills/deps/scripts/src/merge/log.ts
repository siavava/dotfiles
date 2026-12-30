/** The lines of the merge loop. */
import { terminal } from '@skills/common/output'

/** Prints a line with the clock time before it. */
export function log(text: string): void {
  terminal.say(`${new Date().toTimeString().slice(0, 8)} ${text}`)
}

/** Prints the reason of a stop, and returns its exit code. */
export function stop(reason: string, code = 3): number {
  log(`${reason}; stopping`)
  return code
}
