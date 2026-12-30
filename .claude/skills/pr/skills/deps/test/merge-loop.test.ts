import { expect, test } from "bun:test";
import { isGreen, isRed, readOptions, stateOf } from "../merge-loop.ts";

test.each([
  [["-c", "a,b", "-t", "x y", "1|a", "2|b"], "a,b", "x y", ["1|a", "2|b"]],
  [["-ca", "-tb", "1"], "a", "b", ["1"]],
  [["-c", "--", "--", "-t"], "--", "", ["-t"]],
  [["1", "-c", "a"], "check", "", ["1", "-c", "a"]],
])("the options %j", (args, checks, trailer, specs) => {
  expect(readOptions(args)).toEqual({ checks, trailer, specs });
});

test.each([
  [["-c", "a"], "usage: "],
  [["-x", "1"], "illegal option -- x"],
])("the options %j are refused", (args, message) => {
  expect(() => readOptions(args)).toThrow(message);
});

test("the results have the order of the required checks", () => {
  const statusCheckRollup = [
    { name: "b", conclusion: "" },
    { name: "other", conclusion: "FAILURE" },
    { context: "a", state: "ERROR" },
    { name: "b" },
  ];
  const answer = { mergeable: "UNKNOWN", headRefOid: "0123456789" };
  expect(stateOf({ ...answer, statusCheckRollup }, "a,b")).toEqual({
    mergeable: "UNKNOWN",
    head: "01234567",
    checks: "a=ERROR,b=,b=PENDING",
  });
});

test("each failed state is red", () => {
  expect(isRed("a=SUCCESS,b=FAILURE")).toBe(true);
  expect(isRed("a=CANCELLED")).toBe(true);
  expect(isRed("a=ERROR")).toBe(true);
  expect(isRed("a=SUCCESS,b=PENDING")).toBe(false);
});

test("each required check must pass", () => {
  expect(isGreen("a=SUCCESS,b=SUCCESS", "a,b")).toBe(true);
  expect(isGreen("a=SUCCESS", "a,b")).toBe(false);
  expect(isGreen("", "a")).toBe(false);
});
