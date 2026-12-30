/** The calls of gh, and the JSON answers of GitHub. */
import { jsonDocuments, type JsonFields } from '../json/index.ts'
import { secondsFrom } from '../numbers/index.ts'
import { firstPart, splitWords, strip } from '../text/index.ts'
import {
  NOT_FOUND,
  ranTooLong,
  run,
  type RunOptions,
  type RunResult,
} from './run.ts'

/** The longest reason of gh that a fault shows. */
const REASON = 200

/**
 * GitHub gave no good answer. This says nothing about the pull request, so a
 * caller must not read it as "no" or as "not red".
 */
export class GhFault extends Error {}

function ghSeconds(options: RunOptions): number {
  return options.seconds ?? secondsFrom('GH_SECONDS', 60)
}

/**
 * Asks GitHub, with a limit of 60 seconds. `options.seconds` comes first, then
 * GH_SECONDS.
 */
export function askGh(
  args: readonly string[],
  options: RunOptions = {},
): Promise<RunResult> {
  return run(['gh', ...args], { ...options, seconds: ghSeconds(options) })
}

/** Returns the name of a call: its words before the first option. */
function callOf(args: readonly string[]): string {
  const end = args.findIndex(text => text.startsWith('-'))
  return ['gh', ...args.slice(0, end === -1 ? 3 : Math.min(end, 3))].join(' ')
}

function faultText(call: string, result: RunResult, seconds: number): string {
  const { code, stderr } = result

  if (code === NOT_FOUND) {
    return 'gh is not installed'
  }

  if (ranTooLong(code)) {
    return `${call} gave no answer in ${seconds} seconds`
  }

  const reason = splitWords(firstPart(strip(stderr), REASON)).join(' ')
  return `${call} failed with exit code ${code}${reason && `: ${reason}`}`
}

/** Runs a call of gh that must end well. Throws a `GhFault` for another end. */
export async function mustAskGh(
  args: readonly string[],
  options: RunOptions = {},
): Promise<string> {
  const result = await askGh(args, options)

  if (result.code !== 0) {
    throw new GhFault(faultText(callOf(args), result, ghSeconds(options)))
  }

  return result.stdout
}

/** Returns the JSON documents of an answer. */
async function documentsOf(
  args: readonly string[],
  options: RunOptions,
): Promise<unknown[]> {
  const text = await mustAskGh(args, options)

  try {
    return jsonDocuments(text)
  } catch {
    throw new GhFault(`${callOf(args)} gave an answer that is not JSON`)
  }
}

/** Returns the JSON object of an answer. Throws a `GhFault` for no answer. */
export async function ghObject<Answer extends object = JsonFields>(
  args: readonly string[],
  options: RunOptions = {},
): Promise<Answer> {
  const [answer] = await documentsOf(args, options)

  if (typeof answer !== 'object' || answer === null || Array.isArray(answer)) {
    throw new GhFault(`${callOf(args)} gave no JSON object`)
  }

  return answer as Answer
}

/** Returns the JSON objects of an answer with `--paginate`, one for each page. */
export async function ghPages<Page extends object>(
  args: readonly string[],
  options: RunOptions = {},
): Promise<Page[]> {
  return await documentsOf(args, options) as Page[]
}

/**
 * Returns the items of a JSON list. gh joins the pages of a list, and an old gh
 * prints one list for each page.
 */
export async function ghList<Item>(
  args: readonly string[],
  options: RunOptions = {},
): Promise<Item[]> {
  const pages = await documentsOf(args, options)

  if (pages.length === 0 || !pages.every(Array.isArray)) {
    throw new GhFault(`${callOf(args)} gave no JSON list`)
  }

  return pages.flat() as Item[]
}

/** Returns an answer, or null when GitHub gave none. */
export async function orNull<Answer>(
  answer: Promise<Answer>,
): Promise<Answer | null> {
  try {
    return await answer
  } catch (error) {
    if (error instanceof GhFault) {
      return null
    }

    throw error
  }
}
