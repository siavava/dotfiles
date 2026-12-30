import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "bun:test";
import { handleOf, sessionCell } from "../lib/ledger.ts";
import { run } from "../lib/spawn.ts";
import { checkStall, stallFault } from "../lib/stall-check.ts";
import { ageInSeconds } from "../lib/transcript.ts";

test.each([
  ["ok 600s", undefined],
  ["ok 601s", "idle 601s"],
  ["PENDING Bash 601s", "PENDING Bash 601s"],
])("the fault of the stall report %j is %j", (report, fault) => {
  expect(stallFault(report)).toBe(fault);
});

test("a time limit ends a stall check that hangs", () => {
  const home = mkdtempSync(join(tmpdir(), "operator-test."));
  const before = process.env.HOME;
  const folder = join(home, ".claude/projects/-wt");
  mkdirSync(folder, { recursive: true });
  // A read of a pipe without a writer does not end.
  expect(run("mkfifo", [join(folder, "a.jsonl")]).code).toBe(0);

  try {
    process.env.HOME = home;
    expect(checkStall("/wt", 1000)).toBe("the stall check took over 1 seconds");
  } finally {
    process.env.HOME = before;
    rmSync(home, { recursive: true, force: true });
  }
});

test.each([
  ["fonts", "local_1", "fonts (local_1)"],
  ["fix (menu)", "local_1", "fix (menu) (local_1)"],
  ["fix (menu)", undefined, "fix (menu) (\u2014)"],
  ["fix (menu) now", undefined, "fix (menu) now"],
])("the handle %j with the id %j has the cell %j", (handle, id, cell) => {
  expect(sessionCell(handle, id)).toBe(cell);
  expect(handleOf(cell)).toBe(handle);
});

test("the age of an event is a number of whole seconds", () => {
  const now = Date.parse("2026-01-01T00:01:00Z");
  expect(ageInSeconds("2026-01-01T00:00:00.500Z", now)).toBe(59);
  expect(ageInSeconds("2026-01-01T02:00:00+02:00", now)).toBe(60);
  expect(ageInSeconds("2026-01-01T00:01:00.500Z", now)).toBe(0);
  expect(ageInSeconds("2026-01-01T00:02:00Z", now)).toBe(-60);
  expect(() => ageInSeconds("2026-01-01T00:00:00", now)).toThrow();
});
