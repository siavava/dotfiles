#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * Check a sub-session's branch before it lands. Prints one line per check,
 * "ok", "WARN" or "FAIL", and exits 1 if any check fails.
 *
 * usage: check-branch.ts <worktree> [--base <ref>]
 *                        [--pr <n> --repo <owner/name>]
 *
 * Checks: the branch name, the base is an ancestor, each commit's signature,
 * identity and subject, attribution and em-dashes in messages, the width of
 * added lines, and processes that name the worktree. With --pr: the title,
 * the head branch and the body.
 */
import { enterFolder, required, wholeNumber } from "./lib/arguments.ts";
import {
  checkBase,
  checkBranchName,
  checkMessages,
  checkSignatures,
  checkSubjects,
} from "./lib/branch-checks.ts";
import { checkWidth } from "./lib/line-width.ts";
import { checkProcesses } from "./lib/processes.ts";
import { checkPullRequest } from "./lib/pull-request-checks.ts";
import { Report } from "./lib/report.ts";
import { runScript, scriptName, Stop } from "./lib/stop.ts";

interface Options {
  base: string;
  pr: string;
  repo: string;
}

runScript((args) => {
  const worktree = required(args[0], "1", "worktree path");
  const { base, pr, repo } = readOptions(args.slice(1));
  enterFolder(worktree, 2);

  const report = new Report();
  checkBranchName(report);
  const count = checkBase(report, base);
  checkSignatures(report, base, count);
  checkSubjects(report, base);
  checkMessages(report, base);
  checkWidth(report, base);
  checkProcesses(report, worktree);

  if (pr !== "") {
    checkPullRequest(report, pr, repo);
  }

  return report.failed ? 1 : 0;
});

function readOptions(args: string[]): Options {
  const options: Options = { base: "origin/main", pr: "", repo: "" };

  for (let index = 0; index < args.length; index += 2) {
    const name = args[index]?.replace(/^--/, "") ?? "";

    if (!args[index]?.startsWith("--") || !isOption(name)) {
      throw new Stop(2, `unknown option ${args[index]}`);
    }

    const value = args[index + 1];

    if (value === undefined) {
      throw new Stop(1, `${scriptName()}: $2: unbound variable`);
    }

    if (name === "pr") {
      wholeNumber(value, "--pr");
    }

    options[name] = value;
  }

  return options;
}

function isOption(name: string): name is keyof Options {
  return name === "base" || name === "pr" || name === "repo";
}
