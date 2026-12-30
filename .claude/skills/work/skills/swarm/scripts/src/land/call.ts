/** The arguments of `land.ts`. */
import { Stop } from '@skills/common/output'

import type { Config, RepoInUse } from '#config'

/** The options before the arguments. An empty text means not given. */
export interface LandOptions {
  /** The words of the user that allow this merge. */
  word: string
  /** Why the `??` line is not a request to wait. */
  reason: string
  /** Accept a comment that proves the jobs that GitHub did not start. */
  local: boolean
  /** The merge is done: do only the steps after it. */
  after: boolean
}

/** One merge. */
export interface Landing extends LandOptions {
  config: Config
  repo: RepoInUse
  /** The number of the pull request. */
  id: string
  slug: string
  /** The full hash of the head that the operator read. */
  head: string
  note: string
}

/** Reads the options, and returns them with the arguments after them. */
export function parseOptions(
  args: readonly string[],
): { options: LandOptions, rest: string[] } {
  const options: LandOptions = { word: '', reason: '', local: false, after: false }
  const rest = [...args]

  /** Takes the value of an option, or stops with no text. */
  const value = (): string => {
    const text = rest.shift()

    if (text === undefined) {
      throw new Stop(2)
    }

    return text
  }

  while (rest.length > 0) {
    switch (rest[0]) {
      case '--word':
        rest.shift()
        options.word = value()
        break
      case '--not-a-wait':
        rest.shift()
        options.reason = value()
        break
      case '--local':
        rest.shift()
        options.local = true
        break
      case '--after':
        rest.shift()
        options.after = true
        break
      default:
        return { options, rest }
    }
  }

  return { options, rest }
}

/** Returns `<repo>#<n>`, the name of the pull request. */
export function nameOf({ repo, id }: Pick<Landing, 'repo' | 'id'>): string {
  return `${repo.name}#${id}`
}

/** Stops the script with a reason. */
export function stopLanding(landing: Pick<Landing, 'repo' | 'id'>, why: string): never {
  throw new Stop(1, `${nameOf(landing)} STOP: ${why}`)
}
