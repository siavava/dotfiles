#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * usage: pr.ts watch [minutes]
 *        pr.ts ready <output file of pr.ts watch>
 *        pr.ts facts [--local] <repo> <pr> <slug>
 *        pr.ts ci [repo ...]
 *
 * watch  Waits until a pull request can go to the merge check, prints each one
 *        as "repo#number branch checks=N" and ends with 0. Ends with 1 after
 *        the deadline (45 minutes by default). In both cases it also prints
 *        each other open pull request of the swarm with the reason why it is
 *        not ready.
 * ready  Prints the facts of each pull request in the file, then the free disk
 *        space.
 * facts  Prints what the operator reads before a merge. "!!" starts a fault.
 *        "??" starts a text that can be a request to wait. Ends with 0, with 1
 *        for a fault, or with 3 when only "??" lines are left. --local accepts
 *        a check that GitHub did not start when a comment proves it
 *        (phases/faults.md). Of the proofs for the head, only the newest one
 *        counts.
 * ci     Prints for each open pull request the checks that passed, that run,
 *        that ended in another way, and that GitHub did not start. A job that
 *        did not start failed with no step.
 */
import { openConfig, type Config } from './lib/config.ts'
import { terminal } from './lib/output.ts'
import { hasText, textOfFile } from './lib/pr-body.ts'
import { ci } from './lib/pr-ci.ts'
import { facts } from './lib/pr-facts.ts'
import { ready } from './lib/pr-ready.ts'
import { watch } from './lib/pr-watch.ts'
import { runMain } from './lib/stop.ts'
import { usage } from './lib/usage.ts'
import { checkPullNumber } from './lib/worktree-number.ts'

/** The minutes that `watch` waits when the caller gives none. */
const MINUTES = '45'

type Command = (config: Config, args: string[]) => Promise<number>

const COMMANDS: Record<string, Command> = {
  watch(config, [minutes]) {
    const text = minutes || MINUTES

    if (!/^\d+$/.test(text)) {
      usage()
    }

    return watch(config, Number(text))
  },

  ready(config, [file = '']) {
    if (!hasText(file)) {
      usage()
    }

    return ready(config, textOfFile(file))
  },

  facts(config, args) {
    const localProof = args[0] === '--local'
    const names = localProof ? args.slice(1) : args

    if (names.length !== 3) {
      usage()
    }

    const [repo, number, slug] = names as [string, string, string]
    checkPullNumber(number)
    return facts(config, { repo, number, slug, localProof }, terminal)
  },

  ci,
}

async function main(): Promise<number> {
  const [name = '', ...args] = process.argv.slice(2)

  if (!Object.hasOwn(COMMANDS, name)) {
    usage()
  }

  return COMMANDS[name]!(openConfig(), args)
}

if (import.meta.main) {
  await runMain(main)
}
