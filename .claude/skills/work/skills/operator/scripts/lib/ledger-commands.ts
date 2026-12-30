import {
  cellText,
  COLUMNS,
  handleOf,
  rowOf,
  rowText,
  utcMinute,
} from "./ledger.ts";
import type { Column, Ledger, Row } from "./ledger.ts";
import { Stop } from "./stop.ts";
import { stallReport } from "./transcript.ts";

const STATES = [
  "starting",
  "working",
  "NEEDS USER",
  "BLOCKED",
  "READY FOR PR",
  "PR open",
  "merged",
  "pushed",
  "DONE",
  "stalled",
];
const STALL_SECONDS = 600;

/** The columns that `set` can write. The handle makes the session cell. */
const VALUES = COLUMNS.filter((column) => column !== "session");

type Key = Exclude<Column, "session"> | "id" | "wt" | "log";
type Given = Partial<Record<Key, string>>;

export function init(ledger: Ledger, label: string | undefined): void {
  if (ledger.exists()) {
    throw new Stop(1, `${ledger.path} exists`);
  }

  if (label !== undefined) {
    ledger.title += ` ${label}`;
  }

  ledger.write();
  console.log(ledger.path);
}

/** Adds or changes one row, and prints only that row. */
export function setRow(ledger: Ledger, handle: string, pairs: string[]): void {
  const given = readPairs(pairs);
  checkState(given.state);

  const row = ledger.find(handle) ?? addRow(ledger, handle);
  fillRow(row, handle, given);

  if (given.wt !== undefined) {
    ledger.setWorktree(handle, given.wt);
  }

  if (given.log !== undefined) {
    ledger.addLog(`${handle}: ${given.log}`);
  }

  ledger.write();
  console.log(rowText(row));
}

/** Reads the "key=value" arguments of `set`. */
function readPairs(pairs: string[]): Given {
  const given: Given = {};

  for (const pair of pairs) {
    const equals = pair.indexOf("=");
    const key = pair.slice(0, Math.max(equals, 0));

    if (!isKey(key)) {
      throw new Stop(1, `unknown key in '${pair}'`);
    }

    given[key] = pair.slice(equals + 1);
  }

  return given;
}

function isKey(text: string): text is Key {
  return [...VALUES, "id", "wt", "log"].includes(text);
}

function checkState(state: string | undefined): void {
  if (state !== undefined && !STATES.includes(state)) {
    throw new Stop(
      1,
      `unknown state '${state}'. Use one of: ${STATES.join(", ")}`,
    );
  }
}

function addRow(ledger: Ledger, handle: string): Row {
  const row = rowOf([handle]);
  row.state = "starting";
  row.at = utcMinute();
  ledger.rows.push(row);

  return row;
}

/** A new state sets the time of the report, unless the caller gives it. */
function fillRow(row: Row, handle: string, given: Given): void {
  if (given.id !== undefined) {
    row.session = `${handle} (${given.id})`;
  }

  if (given.state !== undefined && given.state !== row.state) {
    row.at = utcMinute();
  }

  for (const column of VALUES) {
    const value = given[column];

    if (value !== undefined) {
      row[column] = cellText(value);
    }
  }
}

/** Prints each active session that waits or is idle for too long. */
export function stalls(ledger: Ledger): void {
  const paths = ledger.worktrees();
  let found = false;

  for (const row of ledger.rows) {
    const handle = handleOf(row.session);
    const path = paths.get(handle);

    if (!isActive(row) || path === undefined) {
      continue;
    }

    const fault = stallFault(quietReport(path));

    if (fault !== undefined) {
      found = true;
      console.log(`${handle}: ${fault}`);
    }
  }

  if (!found) {
    console.log("no stall");
  }
}

function isActive(row: Row): boolean {
  return row.state === "starting" || row.state === "working";
}

/** A session without a path, or with a bad transcript, gives no report. */
function quietReport(path: string): string {
  if (path === "") {
    return "";
  }

  try {
    return stallReport(path);
  } catch {
    return "";
  }
}

/** Says why a stall report needs a look, or nothing. */
export function stallFault(report: string): string | undefined {
  const age = Number(/(?:^|\s)(\d+)s$/.exec(report)?.[1] ?? 0);

  if (report !== "no transcript" && age <= STALL_SECONDS) {
    return undefined;
  }

  return report.startsWith("ok") ? `idle ${age}s` : report;
}
