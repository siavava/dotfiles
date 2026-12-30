#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * The packages of a swarm: their waits, their owners and their state.
 *
 * usage: plan.ts check                       check the package file
 *        plan.ts path                        print the longest chain that is left
 *        plan.ts next                        print what can start, longest first
 *        plan.ts open                        print the open packages and owners
 *        plan.ts launched <wf_ id> <run.js>  record a start
 *        plan.ts done <repo#n> <id> ...      record a delivery
 *        plan.ts done solo:<wf_ id> <id>     record a solo package that you read
 *        plan.ts answer "USER:<text>" "<the user's words>"
 *        plan.ts audit                       find a delivery that is not recorded
 *        plan.ts restore                     build a lost state from the ledger
 *        plan.ts id <repo> <slug>            print the package of a branch
 *        plan.ts waits <repo> <slug>         print what a branch still waits for
 *        plan.ts landed <repo#n> <id> ...    record a merge that land.ts logs
 *        plan.ts check-done <repo#n> <id> ...   test a record and write nothing
 *
 * An agent runs only "open". The operator records each state.
 */
import { loadConfig } from './lib/config.ts'
import { terminal } from './lib/output.ts'
import { audit } from './lib/plan-audit.ts'
import { check, openWaits, showNext, showOpen, showPath } from './lib/plan-order.ts'
import { onBranch } from './lib/plan-packages.ts'
import {
  checkDone,
  recordAnswer,
  recordDone,
  recordLanded,
  recordStart,
  restore,
} from './lib/plan-record.ts'
import { openPlan, requireState, type Plan } from './lib/plan-state.ts'
import { runMain, Stop, type Work } from './lib/stop.ts'
import { headerText } from './lib/usage.ts'

/** The work of a subcommand and the count of arguments that it takes. */
interface Command {
  takes(count: number): boolean
  work(plan: Plan, rest: string[]): Work
}

const none = (count: number): boolean => count === 0
const two = (count: number): boolean => count === 2
const twoOrMore = (count: number): boolean => count >= 2

/** Prints each line of a list. */
function sayAll(lines: string[]): void {
  for (const line of lines) {
    terminal.say(line)
  }
}

const COMMANDS = new Map<string, Command>([
  ['check', { takes: none, work: plan => check(plan) }],
  ['path', { takes: none, work: plan => showPath(plan) }],
  ['next', { takes: none, work: plan => showNext(plan) }],
  ['open', { takes: none, work: plan => showOpen(plan) }],
  ['audit', { takes: none, work: plan => audit(plan) }],
  ['id', {
    takes: two,
    work: ({ packages }, [repo = '', slug = '']) =>
      sayAll(onBranch(packages, repo, slug)),
  }],
  ['waits', {
    takes: two,
    work: (plan, [repo = '', slug = '']) => sayAll(openWaits(plan, repo, slug)),
  }],
  ['launched', {
    takes: two,
    work: (plan, [run = '', path = '']) => recordStart(plan, run, path),
  }],
  ['done', {
    takes: twoOrMore,
    work: (plan, [source = '', ...names]) => recordDone(plan, source, names),
  }],
  ['landed', {
    takes: twoOrMore,
    work: (plan, [source = '', ...names]) => recordLanded(plan, source, names),
  }],
  ['check-done', {
    takes: twoOrMore,
    work: (plan, [source = '', ...names]) => checkDone(plan, source, names),
  }],
  ['answer', {
    takes: two,
    work: (plan, [gate = '', words = '']) => recordAnswer(plan, gate, words),
  }],
])

/** Runs the command that the arguments name. */
function main(): Work {
  const [name = '', ...rest] = process.argv.slice(2)
  const plan = openPlan(loadConfig())

  if (name === 'restore' && rest.length === 0) {
    return restore(plan)
  }

  requireState(plan.config)
  const command = COMMANDS.get(name)

  if (!command?.takes(rest.length)) {
    throw new Stop(2, headerText(), 'stderr')
  }

  return command.work(plan, rest)
}

if (import.meta.main) {
  await runMain(main)
}
