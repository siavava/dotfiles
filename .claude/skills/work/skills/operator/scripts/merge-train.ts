#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * Squash-merge pull requests one at a time, each only when every check on its
 * head commit has ended green, pinned to that commit. Stops at the first red
 * check, conflict or timeout and says why.
 *
 * usage: REPO=owner/name MIN_CHECKS=<n> MSG_DIR=<dir> merge-train.ts <pr> ...
 * MIN_CHECKS is the number of checks a full run shows on that repo, so a PR
 * whose checks have not all registered yet is not merged early. The newest
 * result of a check counts, and results with one name are one check.
 *
 * The squash commit is "<title> (#<n>)" over one paragraph. MSG_DIR holds
 * <n>.body for each pull request: a short summary of its body as a single
 * paragraph, no lists, at most 600 characters. <n>.subject, when present,
 * replaces a title too long for a subject line; " (#<n>)" is appended to it.
 * A bot's pull request ends its body file with the evilalt co-author line.
 *
 * ALLOW_BEHIND=1 merges a head that lacks commits of its base. BASE=<branch>
 * allows a base other than main. WAIT_SECONDS (2700) is the time limit for the
 * checks of one pull request. LOG_DIR gets merge-<n>.log. POLL_SECONDS (30) is
 * the time between two questions, and SETTLE_SECONDS (8) the time after a
 * merge. Each number is plain, such as 2700, and a time can have a fraction.
 * An expression, such as 45*60, stops the train.
 *
 * The last line of stdout is "train done" or a line with "STOP:" and the
 * reason. A call of gh that fails stops the train. Its error is on stderr.
 *
 * Exit codes: 1 red check, or a wrong variable or argument, 2 conflict,
 * 3 timeout, 4 not merged, 5 commit message, 6 behind the base, 7 other base,
 * 8 closed, 9 gh failed.
 */
import { checkPullNumber, secondsFrom, wholeFrom } from '@skills/common/numbers'
import { runMain, Stop, terminal, WrongInput } from '@skills/common/output'

import { mergeOne, type TrainSettings } from '#merge-train'

/** Returns a variable that the caller must give. */
function required(name: string, hint: string): string {
  const value = process.env[name]

  if (!value) {
    throw new WrongInput(`${name} is absent: ${hint}`)
  }

  return value
}

function readSettings(): TrainSettings {
  const { env } = process

  return {
    repo: required('REPO', 'set REPO=owner/name'),
    minChecks: wholeFrom('MIN_CHECKS', 1),
    waitSeconds: secondsFrom('WAIT_SECONDS', 2700),
    logFolder: env.LOG_DIR || env.TMPDIR || '/tmp',
    messageFolder: required(
      'MSG_DIR',
      'set it to the folder with the files <pr>.body',
    ),
    base: env.BASE || 'main',
    allowBehind: env.ALLOW_BEHIND === '1',
    pollSeconds: secondsFrom('POLL_SECONDS', 30),
    settleSeconds: secondsFrom('SETTLE_SECONDS', 8),
  }
}

/** Checks each number before the first merge. */
function checkNumbers(numbers: readonly string[]): void {
  if (numbers.length === 0) {
    throw new WrongInput('give the number of at least one pull request')
  }

  numbers.forEach(checkPullNumber)
}

async function runTrain(numbers: readonly string[]): Promise<void> {
  const settings = readSettings()
  checkNumbers(numbers)

  for (const number of numbers) {
    await mergeOne(number, settings)
  }

  terminal.say('train done')
}

/**
 * Returns the stop with its reason on stdout. A wrong variable or argument has
 * exit code 1 here, because 2 is a conflict.
 */
function stopOf(error: unknown): Stop {
  if (error instanceof Stop && !(error instanceof WrongInput)) {
    return error
  }

  const text = error instanceof Error ? error.message : String(error)
  return new Stop(1, text.startsWith('STOP:') ? text : `STOP: ${text}`)
}

async function main(): Promise<void> {
  try {
    await runTrain(process.argv.slice(2))
  } catch (error) {
    throw stopOf(error)
  }
}

if (import.meta.main) {
  await runMain(main)
}
