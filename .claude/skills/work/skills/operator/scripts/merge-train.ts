#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * Squash-merge pull requests one at a time, each only when every check on its
 * head commit has ended green, pinned to that commit. Stops at the first red
 * check, conflict or timeout and says why.
 *
 * usage: REPO=owner/name MIN_CHECKS=<n> MSG_DIR=<dir> merge-train.ts <pr> ...
 * MIN_CHECKS is the number of checks a full run shows on that repo, so a PR
 * whose checks have not all registered yet is not merged early.
 *
 * The squash commit is "<title> (#<n>)" over one paragraph. MSG_DIR holds
 * <n>.body for each pull request: a short summary of its body as a single
 * paragraph, no lists, at most 600 characters. <n>.subject, when present,
 * replaces a title too long for a subject line; " (#<n>)" is appended to it.
 * A bot's pull request ends its body file with the evilalt co-author line.
 *
 * ALLOW_BEHIND=1 merges a head that lacks commits of its base. BASE=<branch>
 * allows a base other than main. WAIT_SECONDS (2700) is the time limit for the
 * checks of one pull request. LOG_DIR gets merge-<n>.log. POLL_SECONDS (30) is
 * the time between two questions, and SETTLE_SECONDS (8) the time after a
 * merge. Each number is a plain whole number, such as 2700. An expression, such
 * as 45*60, stops the train.
 *
 * The last line of stdout is "train done" or a line with "STOP:" and the
 * reason. A call of gh that fails stops the train. Its error is on stderr.
 *
 * Exit codes: 1 red check, or a wrong variable or argument, 2 conflict,
 * 3 timeout, 4 not merged, 5 commit message, 6 behind the base, 7 other base,
 * 8 closed, 9 gh failed.
 */
import {
  numberSetting,
  required,
  setting,
  wholeNumber,
} from "./lib/arguments.ts";
import { mergeOne } from "./lib/merge-train.ts";
import type { TrainSettings } from "./lib/merge-train.ts";
import { runScript, Stop } from "./lib/stop.ts";

runScript((numbers) => {
  try {
    return runTrain(numbers);
  } catch (error) {
    throw stopLine(error);
  }
});

function runTrain(numbers: string[]): number {
  const settings = readSettings();
  checkNumbers(numbers);

  for (const number of numbers) {
    mergeOne(number, settings);
  }

  console.log("train done");

  return 0;
}

/** Checks each number before the first merge. */
function checkNumbers(numbers: string[]): void {
  if (numbers.length === 0) {
    throw new Stop(1, "give the number of at least one pull request");
  }

  for (const number of numbers) {
    wholeNumber(number, "pull request");
  }
}

/** Prints the reason on stdout, unless the train printed it. */
function stopLine(error: unknown): Stop {
  const text = error instanceof Error ? error.message : String(error);

  if (text !== "") {
    console.log(`STOP: ${text}`);
  }

  return new Stop(error instanceof Stop ? error.code : 1);
}

function readSettings(): TrainSettings {
  const { env } = process;

  return {
    repo: required(env.REPO, "REPO", "set REPO=owner/name"),
    minChecks: numberSetting("MIN_CHECKS", 1),
    waitSeconds: numberSetting("WAIT_SECONDS", 2700),
    logFolder: setting("LOG_DIR", setting("TMPDIR", "/tmp")),
    messageFolder: required(
      env.MSG_DIR,
      "MSG_DIR",
      "set MSG_DIR to the folder holding <pr>.body files",
    ),
    base: setting("BASE", "main"),
    allowBehind: env.ALLOW_BEHIND === "1",
    pollSeconds: numberSetting("POLL_SECONDS", 30),
    settleSeconds: numberSetting("SETTLE_SECONDS", 8),
  };
}
