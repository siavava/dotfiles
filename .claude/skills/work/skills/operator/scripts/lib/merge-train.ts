import { closeSync, openSync, readFileSync } from "node:fs";
import { askText, GithubFault } from "./github.ts";
import type { Fields } from "./github.ts";
import { linesOf } from "./lines.ts";
import { readState } from "./pull-request-state.ts";
import type { PullRequestState } from "./pull-request-state.ts";
import { gh, trimNewlines } from "./spawn.ts";
import { bodyFile, messageFault, squashSubject } from "./squash-message.ts";
import { scriptName, Stop } from "./stop.ts";
import { errorText } from "./system-error.ts";

const MERGE_LIMIT = 120_000;

export interface TrainSettings {
  repo: string;
  minChecks: number;
  waitSeconds: number;
  logFolder: string;
  messageFolder: string;
  /** The only base branch that a pull request can have. */
  base: string;
  allowBehind: boolean;
  pollSeconds: number;
  settleSeconds: number;
}

/** Merges one pull request, or stops the train and says why. */
export function mergeOne(number: string, settings: TrainSettings): void {
  try {
    mergeSteps(number, settings);
  } catch (error) {
    if (error instanceof GithubFault) {
      throw stop(9, number, error.message);
    }

    throw error;
  }
}

function mergeSteps(number: string, settings: TrainSettings): void {
  const pr = waitForGreen(number, settings);

  if (pr === undefined) {
    console.log(`#${number} already merged`);

    return;
  }

  console.log(`#${number} green on ${pr.sha.slice(0, 8)}: ${pr.checks}`);
  checkBase(number, pr.sha, settings);

  const titled = { number, title: pr.title };
  const fault = messageFault(settings.messageFolder, titled);

  if (fault !== undefined) {
    throw stop(5, number, `commit message: ${fault}`);
  }

  const subject = squashSubject(settings.messageFolder, titled);
  const code = squash(number, pr.sha, subject, settings);
  const commit = checkMerged(number, code, settings);
  showAttribution(number, commit, settings.repo);
  Bun.sleepSync(settings.settleSeconds * 1000);
}

/** Prints the reason on stdout, where the operator reads the train. */
function stop(code: number, number: string, reason: string): Stop {
  console.log(`#${number} STOP: ${reason}`);

  return new Stop(code);
}

/** Polls until each check is green. Returns nothing for a merged one. */
function waitForGreen(
  number: string,
  settings: TrainSettings,
): PullRequestState | undefined {
  const deadline = wholeSeconds() + settings.waitSeconds;

  while (true) {
    const pr = readState(number, settings.repo);

    if (pr.state === "MERGED") {
      return undefined;
    }

    if (pr.state === "CLOSED") {
      throw stop(8, number, "the pull request is closed");
    }

    checkNotBlocked(number, pr);

    if (isReady(pr, settings.minChecks)) {
      return pr;
    }

    if (wholeSeconds() >= deadline) {
      throw stop(
        3,
        number,
        `timed out; checks: ${pr.checks}; mergeable: ${pr.mergeable}`,
      );
    }

    Bun.sleepSync(settings.pollSeconds * 1000);
  }
}

function wholeSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

function checkNotBlocked(number: string, pr: PullRequestState): void {
  if (pr.counts.red > 0) {
    throw stop(
      1,
      number,
      `a check is red on ${pr.sha.slice(0, 8)}: ${pr.checks}`,
    );
  }

  if (pr.mergeable === "CONFLICTING") {
    throw stop(2, number, "conflicts with the base");
  }
}

function isReady(pr: PullRequestState, minChecks: number): boolean {
  const { pending, total } = pr.counts;

  return pending === 0 && total >= minChecks && pr.mergeable === "MERGEABLE";
}

/**
 * Checks the base branch and that the head has its newest commits.
 *
 * A stacked PR merged into its base branch never reaches main, and a later
 * force-push of that base loses it. Green checks on a head that lacks the
 * base's newest commits say nothing about the merged tree.
 */
function checkBase(
  number: string,
  sha: string,
  settings: TrainSettings,
): void {
  const { repo } = settings;
  const base = viewPullRequest(
    number,
    repo,
    "baseRefName",
    (answer) => answer.baseRefName,
  );

  if (base !== settings.base) {
    throw stop(7, number, `base is ${base}, not ${settings.base}`);
  }

  const behind = askText(
    ["api", `repos/${repo}/compare/${base}...${sha}`],
    (answer) => answer.behind_by,
  );

  if (behind !== "0" && !settings.allowBehind) {
    throw stop(
      6,
      number,
      `head is ${behind} commit(s) behind ${base}; rebase and rerun CI`,
    );
  }
}

function viewPullRequest(
  number: string,
  repo: string,
  fields: string,
  read: (answer: Fields) => unknown,
): string {
  const args = ["pr", "view", number, "--repo", repo, "--json", fields];

  return askText(args, read);
}

function logFile(number: string, settings: TrainSettings): string {
  return `${settings.logFolder}/merge-${number}.log`;
}

/** Merges the exact head commit and returns the exit code of gh. */
function squash(
  number: string,
  sha: string,
  subject: string,
  settings: TrainSettings,
): number {
  const path = logFile(number, settings);
  let log: number;

  try {
    log = openSync(path, "w");
  } catch (error) {
    console.error(`${scriptName()}: ${path}: ${errorText(error)}`);

    return 1;
  }

  const { code } = gh(
    [
      "pr",
      "merge",
      number,
      "--repo",
      settings.repo,
      "--squash",
      "--match-head-commit",
      sha,
      "--subject",
      subject,
      "--body-file",
      bodyFile(settings.messageFolder, number),
    ],
    { limit: MERGE_LIMIT, stdoutTo: log, stderrTo: log },
  );
  closeSync(log);

  return code;
}

/** Checks on GitHub that the merge happened, and returns its commit. */
function checkMerged(
  number: string,
  code: number,
  settings: TrainSettings,
): string {
  const merged = askMerged(number, code, settings);
  console.log(`#${number} merge exit ${code} -> ${merged}`);

  if (!merged.startsWith("MERGED")) {
    const end = lastLines(logFile(number, settings), 2);
    throw stop(4, number, `not merged: ${end}`);
  }

  return merged.replace(/^MERGED /, "");
}

/** A fault here leaves it open if the merge happened, and must say so. */
function askMerged(
  number: string,
  code: number,
  settings: TrainSettings,
): string {
  try {
    return viewPullRequest(
      number,
      settings.repo,
      "state,mergeCommit",
      mergeResult,
    );
  } catch (error) {
    if (error instanceof GithubFault) {
      const text = `merge exit ${code}, result not known: ${error.message}`;
      throw new GithubFault(text);
    }

    throw error;
  }
}

/** "<state> <commit>", with no commit before the merge. */
function mergeResult(answer: Fields): string {
  const commit = answer.mergeCommit as Fields | null | undefined;

  return `${answer.state ?? ""} ${commit?.oid ?? ""}`;
}

function lastLines(path: string, count: number): string {
  try {
    const text = readFileSync(path, "utf8").replace(/\n$/, "");

    return trimNewlines(text.split("\n").slice(-count).join("\n"));
  } catch (error) {
    console.error(`${scriptName()}: ${path}: ${errorText(error)}`);

    return "";
  }
}

function showAttribution(number: string, commit: string, repo: string): void {
  const message = askText(
    ["api", `repos/${repo}/commits/${commit}`],
    (answer) => (answer.commit as Fields | undefined)?.message,
  );
  const count = attributionLines(message);
  console.log(`#${number} message attribution lines: ${count}`);
}

export function attributionLines(message: string): number {
  return linesOf(message)
    .filter((line) => /co-authored-by|generated with/i.test(line))
    .length;
}
