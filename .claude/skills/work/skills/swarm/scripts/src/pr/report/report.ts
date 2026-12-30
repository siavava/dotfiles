/** The lines of `pr.ts facts` and the exit code that follows from them. */
import type { Output } from '@skills/common/output'

/** Exit code when only texts for a person to read are left. */
const LOOK = 3

/** Prints the facts of one pull request and keeps what they mean. */
export class Report {
  /** Where the facts and the error texts go. */
  readonly output: Output
  private faults = false
  private looks = false

  constructor(output: Output) {
    this.output = output
  }

  /** Prints a fact. */
  say(line: string): void {
    this.output.say(line)
  }

  /** Prints a fault, which stops the merge. */
  fault(text: string): void {
    this.faults = true
    this.say(`!! ${text}`)
  }

  /** Prints a text that a person must read. */
  look(text: string): void {
    this.looks = true
    this.say(`?? ${text}`)
  }

  /** Returns 1 for a fault, 3 when a person must read a text, or 0. */
  code(): number {
    if (this.faults) {
      return 1
    }

    return this.looks ? LOOK : 0
  }
}
