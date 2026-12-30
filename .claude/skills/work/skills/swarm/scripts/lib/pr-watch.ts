/** `pr.ts watch`: waits until a pull request can go to the merge check. */
import { openConfig, useRepo, type Config, type RepoInUse } from './config.ts'
import { terminal, type Output } from './output.ts'
import { sideBySide } from './parallel.ts'
import { patternOf } from './pattern.ts'
import { hasText, textOfFile } from './pr-body.ts'
import { countChecks } from './pr-checks.ts'
import { listForWatch, type OpenPullRequest } from './pr-github.ts'
import { chomp, run } from './run.ts'
import { runsFault } from './runs.ts'
import { sibling } from './sibling.ts'
import { fail } from './stop.ts'
import { firstLine, linesOf } from './text.ts'
import { waitFirst } from './wait-text.ts'

/** Seconds between two looks at GitHub. */
const PAUSE = 90

/**
 * Returns the reasons in the answer of GitHub why a pull request is not ready,
 * or an empty text.
 */
export function listedReasons(
  pull: OpenPullRequest,
  minimum: number,
  hold: RegExp,
): string {
  const { red, pending, total } = countChecks(pull.statusCheckRollup ?? [])
  const asks = waitFirst(pull.body, hold)

  return [
    pull.isDraft ? 'draft' : '',
    mergeableReason(pull.mergeable),
    red > 0 ? `${red} red` : '',
    pending > 0 ? `${pending} checks run` : '',
    total < minimum ? `checks ${total} of ${minimum}` : '',
    asks === '' ? '' : `asks to wait: ${asks}`,
  ].filter(Boolean).join(', ').replace(/[ \t]+$/, '')
}

function mergeableReason(mergeable: string): string {
  if (mergeable === 'CONFLICTING') {
    return 'conflict'
  }

  return mergeable === 'MERGEABLE' ? '' : 'mergeable not known'
}

/** Returns the first reason that is not in the answer of GitHub. */
async function otherReason(
  repo: RepoInUse,
  pull: OpenPullRequest,
  output: Output,
): Promise<string> {
  const place = `${repo.messages}/${pull.number}`

  if (!hasText(`${place}.body`)) {
    return 'no squash message'
  }

  if (hasText(`${place}.waits`)) {
    return `the closer waits for: ${firstLine(textOfFile(`${place}.waits`))}`
  }

  return runsFault(repo.gh, pull.headRefOid, output)
}

/**
 * Tells if a pull request is of the swarm. Another one has no message and no
 * package.
 */
async function isOfSwarm(
  repo: RepoInUse,
  pull: OpenPullRequest,
  output: Output,
): Promise<boolean> {
  if (hasText(`${repo.messages}/${pull.number}.body`)) {
    return true
  }

  const { stdout } = await run(
    [...sibling('plan'), 'id', repo.name, pull.headRefName],
    { stderr: output },
  )

  return chomp(stdout) !== ''
}

/**
 * Prints `+` before a pull request that is ready and `-` before each other one
 * of the swarm.
 */
async function lookAt(
  config: Config,
  name: string,
  hold: RegExp,
  output: Output,
): Promise<void> {
  const repo = useRepo(config, name)
  const pulls = await listForWatch(repo.gh, output)

  // One pull request with no list of checks makes the full answer unusable.
  if (!pulls?.every(pull => Array.isArray(pull.statusCheckRollup))) {
    output.say(`- ${name}: no answer from GitHub`)
    return
  }

  for (const pull of pulls) {
    if (!await isOfSwarm(repo, pull, output)) {
      continue
    }

    const id = `${name}#${pull.number} ${pull.headRefName}`
    const why = listedReasons(pull, repo.min_checks, hold)
      || await otherReason(repo, pull, output)

    if (why === '') {
      output.say(`+ ${id} checks=${pull.statusCheckRollup!.length}`)
    } else {
      output.say(`- ${id}: ${why}`)
    }
  }
}

/** The lines of one look at all repositories. */
export interface Seen {
  /** The pull requests that are ready, without their mark. */
  ready: string[]
  /** All others, with the mark `- `. */
  skipped: string[]
}

/** Splits the lines of `lookAt`. */
export function splitSeen(text: string): Seen {
  const lines = linesOf(text)

  return {
    ready: lines.filter(line => line.startsWith('+ ')).map(line => line.slice(2)),
    skipped: lines.filter(line => line.startsWith('- ')),
  }
}

async function lookAtAll(config: Config): Promise<Seen> {
  const hold = patternOf(config, 'hold_re')
  const { text } = await sideBySide(
    Object.keys(config.repos),
    (name, output) => lookAt(config, name, hold, output),
  )

  return splitSeen(text)
}

/** Returns the time in full seconds. */
function now(): number {
  return Math.floor(Date.now() / 1000)
}

function pauseSeconds(): number {
  const text = process.env.POLL_SECONDS || String(PAUSE)
  const seconds = Number(text)

  if (!Number.isFinite(seconds)) {
    fail(`POLL_SECONDS is not a number of seconds: ${text}`)
  }

  return seconds
}

function printSeen({ ready, skipped }: Seen): void {
  const lines = ready.length > 0
    ? ['READY', ...ready]
    : ['none ready at the deadline']

  if (skipped.length > 0) {
    lines.push('NOT READY', ...skipped)
  }

  for (const line of lines) {
    terminal.say(line)
  }
}

/**
 * Looks at all repositories until a pull request is ready or the minutes are
 * over. Prints what it saw last. Returns 0 when a pull request is ready.
 */
export async function watch(config: Config, minutes: number): Promise<number> {
  const deadline = now() + minutes * 60
  let seen = await lookAtAll(config)

  while (seen.ready.length === 0) {
    const left = deadline - now()

    if (left <= 0) {
      break
    }

    await Bun.sleep(Math.max(0, Math.min(pauseSeconds(), left)) * 1000)
    // The operator can change the configuration while this waits.
    seen = await lookAtAll(openConfig())
  }

  printSeen(seen)
  return seen.ready.length > 0 ? 0 : 1
}
