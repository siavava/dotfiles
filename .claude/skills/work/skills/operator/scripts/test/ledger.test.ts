import { expect, test } from "bun:test";
import { stallFault } from "../lib/ledger-commands.ts";
import { ageInSeconds } from "../lib/transcript.ts";

test.each([
  ["ok 600s", undefined],
  ["ok 601s", "idle 601s"],
  ["PENDING Bash 601s", "PENDING Bash 601s"],
])("the fault of the stall report %j is %j", (report, fault) => {
  expect(stallFault(report)).toBe(fault);
});

test("the age of an event is a number of whole seconds", () => {
  const now = Date.parse("2026-01-01T00:01:00Z");
  expect(ageInSeconds("2026-01-01T00:00:00.500Z", now)).toBe(59);
  expect(ageInSeconds("2026-01-01T02:00:00+02:00", now)).toBe(60);
  expect(ageInSeconds("2026-01-01T00:01:00.500Z", now)).toBe(0);
  expect(ageInSeconds("2026-01-01T00:02:00Z", now)).toBe(-60);
  expect(() => ageInSeconds("2026-01-01T00:00:00", now)).toThrow();
});
