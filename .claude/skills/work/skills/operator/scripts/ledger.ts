#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * Keep the operator's ledger, one row at a time.
 *
 * usage: ledger.ts <file> init [label]
 *        ledger.ts <file> set <handle> [key=value ...]
 *        ledger.ts <file> log <text>
 *        ledger.ts <file> show
 *        ledger.ts <file> stalls
 *
 * set adds the row if the handle is new, and prints only that row. Keys: id
 * (the local_... session id), task, repo, branch, state, pr, at, next, wt (the
 * session's worktree path, kept beside the ledger for stalls), log (one log
 * line to add). A new state sets at to now (UTC) unless at is given.
 * stalls runs stall.ts on each starting or working session, for 60 seconds at
 * most, and prints only the sessions to look at: a last call that waits or a
 * session that is idle for over 10 minutes, no worktree path (give wt), no
 * transcript, or a check that failed or took too long.
 */
import { runMain, terminal } from '@skills/common/output'
import { help } from '@skills/common/usage'

import { init, Ledger, setRow, stalls } from '#ledger'

async function runCommand(
  ledger: Ledger,
  command: string,
  rest: string[],
): Promise<void> {
  const [first, ...others] = rest

  if (command === 'set' && first !== undefined) {
    setRow(ledger, first, others)
  } else if (command === 'log' && first !== undefined) {
    const line = ledger.addLog(rest.join(' '))
    ledger.write()
    terminal.say(line)
  } else if (command === 'show') {
    terminal.say(ledger.table())
  } else if (command === 'stalls') {
    await stalls(ledger)
  } else {
    help()
  }
}

async function main(): Promise<void> {
  const [file, command, ...rest] = process.argv.slice(2)

  if (!file || command === undefined) {
    help()
  }

  const ledger = new Ledger(file)

  if (command === 'init') {
    init(ledger, rest[0])
    return
  }

  ledger.read()
  await runCommand(ledger, command, rest)
}

if (import.meta.main) {
  await runMain(main)
}
