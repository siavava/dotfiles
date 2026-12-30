#!/usr/bin/env -S bun --no-env-file --config=/dev/null
import { Ledger } from "./lib/ledger.ts";
import { init, setRow, stalls } from "./lib/ledger-commands.ts";
import { runScript, Stop } from "./lib/stop.ts";

const USAGE = `Keep the operator's ledger, one row at a time.

usage:
  ledger.ts <file> init [label]
  ledger.ts <file> set <handle> [key=value ...]
  ledger.ts <file> log <text>
  ledger.ts <file> show
  ledger.ts <file> stalls

set adds the row if the handle is new, and prints only that row. Keys: id
(the local_... session id), task, repo, branch, state, pr, at, next, wt (the
session's worktree path, kept beside the ledger for stalls), log (one log
line to add). A new state sets at to now (UTC) unless at is given.
stalls runs stall.ts on each starting or working session, for 60 seconds at
most, and prints only the sessions to look at: a last call that waits or a
session that is idle for over 10 minutes, no worktree path (give wt), no
transcript, or a check that failed or took too long.
`;

runScript((args) => {
  const [file, command, ...rest] = args;

  if (file === undefined || command === undefined) {
    throw new Stop(1, USAGE);
  }

  const ledger = new Ledger(file);

  if (command === "init") {
    init(ledger, rest[0]);

    return 0;
  }

  ledger.read();
  runCommand(ledger, command, rest);

  return 0;
});

function runCommand(ledger: Ledger, command: string, rest: string[]): void {
  const [first, ...others] = rest;

  if (command === "set" && first !== undefined) {
    setRow(ledger, first, others);
  } else if (command === "log" && first !== undefined) {
    const line = ledger.addLog(rest.join(" "));
    ledger.write();
    console.log(line);
  } else if (command === "show") {
    console.log(ledger.table());
  } else if (command === "stalls") {
    stalls(ledger);
  } else {
    throw new Stop(1, USAGE);
  }
}
