import { expect, test } from "bun:test";
import {
  isGreen,
  isRed,
  readOptions,
  readPollSeconds,
  stateOf,
  triesPerLine,
} from "../merge-loop.ts";

test.each([
  [
    ["-c", " a, b ", "-t", "x y", "1|a", "2|b"],
    ["a", "b"],
    "x y",
    ["1|a", "2|b"],
  ],
  [["-ca", "-tb", "1"], ["a"], "b", ["1"]],
  [["-c", "--", "--", "-t"], ["--"], "", ["-t"]],
  [["1", "-c", "a"], ["check"], "", ["1", "-c", "a"]],
])("the options %j", (args, checks, trailer, specs) => {
  expect(readOptions(args)).toEqual({ checks, trailer, specs });
});

test.each([
  [["-c", "a"], "usage: "],
  [["-x", "1"], "illegal option -- x"],
  [["-c", "", "1"], "empty check name"],
  [["-c", "a, ", "1"], "empty check name"],
])("the options %j are refused", (args, message) => {
  expect(() => readOptions(args)).toThrow(message);
});

test("the results have the order of the required checks", () => {
  const statusCheckRollup = [
    { name: "b", conclusion: "" },
    { name: "other", conclusion: "FAILURE" },
    { context: "a", state: "ERROR" },
  ];
  const answer = {
    state: "OPEN",
    mergeable: "UNKNOWN",
    headRefOid: "0123456789",
  };
  expect(stateOf({ ...answer, statusCheckRollup }, ["a", "b", "c"])).toEqual({
    state: "OPEN",
    mergeable: "UNKNOWN",
    head: "01234567",
    checks: [
      { name: "a", result: "ERROR" },
      { name: "b", result: "PENDING" },
      { name: "c", result: "NOT FOUND" },
    ],
  });
});

test("an answer with a null list of checks has no results", () => {
  const { checks } = stateOf({ statusCheckRollup: null }, ["a"]);
  expect(checks).toEqual([{ name: "a", result: "NOT FOUND" }]);
});

const EARLY = "2026-01-01T10:00:00Z";
const LATE = "2026-01-01T11:00:00Z";
const NOT_STARTED = "0001-01-01T00:00:00Z";

test.each([
  ["a later start", "SUCCESS", LATE, "FAILURE", EARLY, "SUCCESS"],
  ["a rerun that did not start", "", NOT_STARTED, "FAILURE", LATE, "PENDING"],
  ["the worst of one start", "FAILURE", LATE, "SUCCESS", LATE, "FAILURE"],
])("the newest result counts: %s", (_, one, start, two, other, result) => {
  const first = { name: "a", conclusion: one, startedAt: start };
  const second = { name: "a", conclusion: two, startedAt: other };

  for (const statusCheckRollup of [[first, second], [second, first]]) {
    const { checks } = stateOf({ statusCheckRollup }, ["a"]);
    expect(checks).toEqual([{ name: "a", result }]);
  }
});

test.each([
  ["green", ["SUCCESS", "SKIPPED", "NEUTRAL"]],
  ["pending", ["PENDING", "EXPECTED", "NOT FOUND"]],
  [
    "red",
    [
      "FAILURE",
      "ERROR",
      "CANCELLED",
      "TIMED_OUT",
      "ACTION_REQUIRED",
      "STARTUP_FAILURE",
      "STALE",
    ],
  ],
])("a check is %s for %j", (state, results) => {
  for (const result of results) {
    const checks = [
      { name: "error-pages", result: "SUCCESS" },
      { name: "b", result },
    ];
    expect([result, isGreen(checks), isRed(checks)])
      .toEqual([result, state === "green", state === "red"]);
  }
});

test("POLL_SECONDS is a number, and 20 without a value", () => {
  expect([readPollSeconds(), readPollSeconds("0.5")]).toEqual([20, 0.5]);
  expect(() => readPollSeconds("20s")).toThrow("not a number: 20s");
});

test("a wait writes at most one line each minute", () => {
  expect([20, 25, 90].map(triesPerLine)).toEqual([3, 3, 1]);
});
