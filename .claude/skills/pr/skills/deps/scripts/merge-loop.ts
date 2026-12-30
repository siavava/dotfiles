#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * Serial Dependabot merge loop. Merges the given PRs in order; after each
 * merge the rest usually turn CONFLICTING on the lockfile, so it asks
 * Dependabot to rebase (once per head SHA) and waits for the required checks
 * to pass before merging. A PR that is merged already is skipped.
 *
 * usage: merge-loop.ts [-c check1,check2] [-t "trailer line"] "N|subject" ...
 *
 *   -c  comma-separated names of the checks that must pass
 *       (statusCheckRollup .name for GitHub Actions, .context for commit
 *       statuses). The newest result of a name counts. Default: "check".
 *   -t  squash body, normally a single Co-authored-by trailer. Default: empty.
 *
 * Run from inside the repository. Needs gh with merge rights. Stops at the
 * first PR that it cannot merge. Exit codes: 0 = all merged, 1 = wrong usage,
 * 2 = a required check is red, 3 = any other stop (a closed PR, a conflict
 * that stays, a refused merge, a failed gh call, no more tries).
 *
 * POLL_SECONDS (20) is the time between two questions. One PR gets at most 180
 * questions (one hour), and a rebase gets 45 of them (15 minutes). During a
 * wait, a line each minute names the checks that did not pass. A gh call gets
 * 60 seconds (GH_SECONDS), and a merge gets 120.
 */
import { secondsFrom } from '@skills/common/numbers'
import { runMain, Stop, WrongInput } from '@skills/common/output'
import { usage } from '@skills/common/usage'

import { mergeAll } from '#merge'
import { readOptions, type Options } from '#options'

interface Settings {
  options: Options
  pollSeconds: number
}

function readSettings(): Settings {
  const options = readOptions(process.argv.slice(2))

  if (options.specs.length === 0) {
    usage()
  }

  return { options, pollSeconds: secondsFrom('POLL_SECONDS', 20) }
}

/** Reads the settings. Wrong ones have exit code 1, because 2 is a red check. */
function settingsOrStop(): Settings {
  try {
    return readSettings()
  } catch (error) {
    if (error instanceof WrongInput) {
      throw new Stop(1, error.text, error.stream)
    }

    throw error
  }
}

async function main(): Promise<number> {
  const { options, pollSeconds } = settingsOrStop()
  return await mergeAll(options, pollSeconds)
}

if (import.meta.main) {
  await runMain(main)
}
