#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * Say whether a sub-session is parked: its transcript's last tool call has no
 * result. Prints one line: "ok <age>s" (last call answered), "PENDING <tool>
 * <age>s" (a call waiting that long), or "no transcript".
 *
 * usage: stall.ts <session worktree path>
 */
import { required } from "./lib/arguments.ts";
import { runScript } from "./lib/stop.ts";
import { stallReport } from "./lib/transcript.ts";

runScript((args) => {
  const worktree = required(args[0], "1", "session worktree path");
  console.log(stallReport(worktree));

  return 0;
});
