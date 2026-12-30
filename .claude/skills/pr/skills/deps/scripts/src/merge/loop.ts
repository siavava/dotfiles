/** The wait for each pull request, and its merge. */
import { GhFault } from '@skills/common/process'

import { parseSpec, type Options } from '#options'
import { askForRebase, checkMerged, readState, squash } from './github.ts'
import { log, stop } from './log.ts'
import { describe, isGreen, isRed, type PullState } from './state.ts'

const TRIES = 180
/** The tries that one rebase gets before a conflict is final. */
const REBASE_TRIES = 45
/** GitHub can refuse a merge for a moment after the merge before it. */
const MERGE_TRIES = 3

/** The number of tries between two lines of a wait: one minute or more. */
export function triesPerLine(pollSeconds: number): number {
  return Math.max(1, Math.ceil(60 / pollSeconds))
}

/** Merges each pull request in order, and returns the exit code. */
export async function mergeAll(
  options: Options,
  pollSeconds: number,
): Promise<number> {
  try {
    for (const spec of options.specs) {
      const code = await new PullMerge(spec, options).run(pollSeconds)

      if (code !== 0) {
        return code
      }
    }
  } catch (error) {
    if (error instanceof GhFault) {
      return stop(error.message)
    }

    throw error
  }

  log('all merged')
  return 0
}

/** The merge of one pull request. A step returns an exit code at the end. */
class PullMerge {
  readonly number: string
  readonly subject: string
  readonly options: Options
  /** The head and the try of the last request for a rebase. */
  private asked = { head: '', count: 0 }
  private refused = 0

  constructor(spec: string, options: Options) {
    const { number, subject } = parseSpec(spec)
    this.number = number
    this.subject = subject
    this.options = options
  }

  /** Polls until the pull request merges or must stop. */
  async run(pollSeconds: number): Promise<number> {
    let waitsFor = ''

    for (let count = 0; count < TRIES; count += 1) {
      const now = await readState(this.number, this.options.checks)
      waitsFor = `${describe(now.checks)}, mergeable=${now.mergeable}`
      const code = this.endOf(now) ?? await this.step(now, count)

      if (code !== undefined) {
        return code
      }

      if (count % triesPerLine(pollSeconds) === 0) {
        log(`PR ${this.number} waits at ${now.head}: ${waitsFor}`)
      }

      await Bun.sleep(pollSeconds * 1000)
    }

    return stop(`PR ${this.number} not ready after ${TRIES} tries: ${waitsFor}`)
  }

  /** Returns the exit code of a pull request that needs no more tries. */
  private endOf(now: PullState): number | undefined {
    if (now.state === 'MERGED') {
      log(`PR ${this.number} is merged already; skipping`)
      return 0
    }

    if (now.state === 'CLOSED') {
      return stop(`PR ${this.number} is closed`)
    }

    if (isRed(now.checks)) {
      const checks = describe(now.checks)
      return stop(`PR ${this.number} red at ${now.head}: ${checks}`, 2)
    }

    return undefined
  }

  private async step(
    now: PullState,
    count: number,
  ): Promise<number | undefined> {
    if (now.mergeable === 'CONFLICTING') {
      return await this.rebase(now.head, count)
    }

    if (now.mergeable === 'MERGEABLE' && isGreen(now.checks)) {
      return await this.merge(now.head)
    }

    return undefined
  }

  /** Asks for one rebase of each head, and stops when none comes. */
  private async rebase(
    head: string,
    count: number,
  ): Promise<number | undefined> {
    if (this.asked.head !== head) {
      await askForRebase(this.number, head)
      this.asked = { head, count }
      return undefined
    }

    return count - this.asked.count >= REBASE_TRIES
      ? stop(`PR ${this.number} still conflicting at ${head}, no rebase`)
      : undefined
  }

  private async merge(head: string): Promise<number | undefined> {
    const { number, subject, options } = this
    log(`PR ${number} green at ${head}; merging`)

    if (await squash(number, subject, options.trailer)) {
      return await checkMerged(number)
    }

    this.refused += 1

    return this.refused === MERGE_TRIES
      ? stop(`PR ${number}: GitHub refused ${this.refused} merges`)
      : undefined
  }
}
