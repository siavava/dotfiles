#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * Say whether a sub-session is parked: its transcript's last tool call has no
 * result. Prints one line: "ok <age>s" (last call answered), "PENDING <tool>
 * <age>s" (a call waiting that long), or "no transcript".
 *
 * usage: stall.ts <session worktree path>
 */
import { runMain, terminal } from '@skills/common/output'
import { usage } from '@skills/common/usage'

import { stallReport } from '#stall'

function main(): void {
  const [worktree] = process.argv.slice(2)
  terminal.say(stallReport(worktree || usage()))
}

if (import.meta.main) {
  await runMain(main)
}
