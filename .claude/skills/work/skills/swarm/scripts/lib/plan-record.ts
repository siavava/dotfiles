/** The records of the operator: starts, deliveries, answers, a lost state. */
import { existsSync } from 'node:fs'

import { readText } from './files.ts'
import { asciiJson } from './ordered-json.ts'
import { terminal, type Output } from './output.ts'
import { isGate, needsOf, refuseUnknown } from './plan-packages.ts'
import {
  addRun,
  ledgerEntry,
  ledgerLines,
  loggedDeliveries,
  statePath,
  WF_ID,
  writeLedger,
  writeState,
  type Plan,
} from './plan-state.ts'
import { fullMatch, joinTexts, shown } from './plan-values.ts'
import { fail } from './stop.ts'
import { sortedSet, strip } from './text.ts'

/** The fields of the CONFIG block of a run file that a start reads. */
interface RunBlock {
  packages: { id: string }[]
  heavySlots: number
}

/** The CONFIG block of a run file. `^` also accepts other line ends. */
const BLOCK = /(?<![^\n])const CONFIG = ([\s\S]*?)(?<![^\n])\/\/ CONFIG:END/

/** Returns the CONFIG block of a run file, or stops when it has none. */
export function runBlock(path: string): RunBlock {
  const found = BLOCK.exec(readText(path))
  let block: Partial<RunBlock>

  try {
    block = JSON.parse(found![1]!)
  } catch {
    fail(`${path} is not a script of make-run.ts`)
  }

  const { packages, heavySlots } = block

  if (!packages || heavySlots === undefined) {
    throw new Error(`${path}: the block has no "packages" or no "heavySlots"`)
  }

  return { packages, heavySlots }
}

/** Returns the id of an entry in a run file. */
function idOf(entry: { id?: string }): string {
  if (entry.id === undefined) {
    throw new Error('a package of the run file has no "id"')
  }

  return entry.id
}

/** Records the packages and the slots of a run from its script. */
export function recordStart(
  { config, packages, state }: Plan,
  run: string,
  path: string,
  output: Output = terminal,
): void {
  if (!fullMatch(WF_ID, run)) {
    fail(`"${run}" is not the run id. It starts with wf_`)
  }

  const block = runBlock(path)
  const names = block.packages.map(idOf)
  refuseUnknown(packages, names)

  for (const name of names) {
    state.launched.set(name, run)
  }

  state.slots = (state.slots ?? new Map()).set(run, block.heavySlots)
  // The state comes first, so a listed run always has its state.
  writeState(config, state)
  addRun(config, run)
  output.say(`${run}: ${joinTexts(names, ' ')}, ${shown(block.heavySlots)} slots`)
}

/** Stops when a delivery names a wrong source or a wrong package. */
export function checkDone(
  { config, packages }: Plan,
  source: string,
  names: string[],
): void {
  refuseUnknown(packages, names)
  const repo = source.split('#')[0]!
  const solo = fullMatch(`solo:${WF_ID}`, source)
  const pull = fullMatch('[^#]+#\\p{Nd}+', source) && Object.hasOwn(config.repos, repo)

  if (!solo && !pull) {
    fail(`"${source}" is not <repo#n> or solo:<wf_ id>`)
  }

  for (const name of names) {
    if ((packages.get(name)!.kind === 'solo') !== solo) {
      fail(`${name}: only a solo package takes solo:<wf_ id>`)
    }
  }
}

/** Records in the state what delivered each package. `land.ts` logs the merge. */
export function recordLanded(plan: Plan, source: string, names: string[]): void {
  checkDone(plan, source, names)

  for (const name of names) {
    plan.state.merged.set(name, source)
  }

  writeState(plan.config, plan.state)
}

/**
 * Records what delivered each package, also in the ledger. A delivery that the
 * ledger already has, for example from `land.ts`, gets no second line.
 */
export function recordDone(plan: Plan, source: string, names: string[]): void {
  const logged = loggedDeliveries(plan.config)
  const missing = names.filter(name => logged.get(name) !== source)

  recordLanded(plan, source, names)

  if (missing.length > 0) {
    writeLedger(plan.config, `delivered ${source}: [${missing.join(' ')}]`)
  }
}

/** Records the words of the user that open a gate. */
export function recordAnswer(plan: Plan, gate: string, words: string): void {
  const { config, packages, state } = plan
  const gates = [...packages.values()].flatMap(needsOf).filter(isGate)

  if (!gates.includes(gate)) {
    fail(`no package waits for "${gate}"`)
  }

  if (strip(words) === '') {
    fail("give the user's own words")
  }

  state.merged.set(gate, words)
  writeState(config, state)
  writeLedger(config, `answer ${asciiJson(gate)}: ${asciiJson(words)}`)
}

/** Writes a new state file from the exact lines of the ledger. */
export function restore(
  { config, packages, state }: Plan,
  output: Output = terminal,
): void {
  const path = statePath(config)

  if (existsSync(path)) {
    fail(`${path} exists. Nothing was changed`)
  }

  for (const entry of ledgerLines(config).map(ledgerEntry)) {
    if (entry?.kind === 'delivery') {
      for (const name of entry.names.filter(item => packages.has(item))) {
        state.merged.set(name, entry.source)
      }
    } else if (entry) {
      state.merged.set(entry.gate, entry.words)
    }
  }

  writeState(config, state)

  const names = sortedSet([...state.merged.keys()]).join(' ')
  output.say(`${state.merged.size} deliveries and answers from the ledger: ${names}`)
  output.say('Now run plan.ts audit. The starts are lost: read the worktrees, and '
    + 'give each open package its stage')
}
