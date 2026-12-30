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
 * merge.
 *
 * Exit codes: 1 red check, 2 conflict, 3 timeout, 4 not merged, 5 commit
 * message, 6 behind the base, 7 other base.
 */
import { required, setting } from "./lib/arguments.ts";
import { mergeOne } from "./lib/merge-train.ts";
import type { TrainSettings } from "./lib/merge-train.ts";
import { runScript } from "./lib/stop.ts";

runScript((numbers) => {
  const settings = readSettings();

  for (const number of numbers) {
    mergeOne(number, settings);
  }

  console.log("train done");

  return 0;
});

function readSettings(): TrainSettings {
  const { env } = process;

  return {
    repo: required(env.REPO, "REPO", "set REPO=owner/name"),
    minChecks: Number(setting("MIN_CHECKS", "1")),
    waitSeconds: Number(setting("WAIT_SECONDS", "2700")),
    logFolder: setting("LOG_DIR", setting("TMPDIR", "/tmp")),
    messageFolder: required(
      env.MSG_DIR,
      "MSG_DIR",
      "set MSG_DIR to the folder holding <pr>.body files",
    ),
    base: setting("BASE", "main"),
    allowBehind: env.ALLOW_BEHIND === "1",
    pollSeconds: Number(setting("POLL_SECONDS", "30")),
    settleSeconds: Number(setting("SETTLE_SECONDS", "8")),
  };
}
