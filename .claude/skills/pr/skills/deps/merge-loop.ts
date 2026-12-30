#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * Serial Dependabot merge loop. Merges the given PRs in order; after each
 * merge the rest usually turn CONFLICTING on the lockfile, so it asks
 * Dependabot to rebase (once per head SHA) and waits for the required checks
 * to pass before merging. A PR that is merged already is skipped.
 *
 * usage: merge-loop.ts [-c check1,check2] [-t "trailer line"] "N|subject" ...
 *   -c  comma-separated names of the checks that must pass
 *       (statusCheckRollup .name for GitHub Actions, .context for commit
 *       statuses). The newest result of a name counts. Default: "check".
 *   -t  squash body, normally a single Co-authored-by trailer. Default: empty.
 *
 * Run from inside the repository. Needs gh with merge rights. Stops at the
 * first PR that it cannot merge. Exit codes: 0 = all merged, 1 = wrong usage,
 * 2 = a required check is red, 3 = any other stop (a closed PR, a conflict
 * that stays, a refused merge, a failed gh call, no more tries).
 *
 * POLL_SECONDS (20) is the time between two questions. One PR gets at most 180
 * questions (one hour), and a rebase gets 45 of them (15 minutes). During a
 * wait, a line each minute names the checks that did not pass.
 */
import { spawnSync } from "node:child_process";
import { basename } from "node:path";

const USAGE =
  'usage: merge-loop.ts [-c checks] [-t trailer] "N|subject" ...';
const TRIES = 180;
/** The tries that one rebase gets before a conflict is final. */
const REBASE_TRIES = 45;
/** GitHub can refuse a merge for a moment after the merge before it. */
const MERGE_TRIES = 3;

const STATE_FIELDS = "state,mergeable,headRefOid,statusCheckRollup";

/** The ends of a check that do not stop a merge. */
const PASSED = ["SUCCESS", "SKIPPED", "NEUTRAL"];
/** The results of a check that did not end. */
const PENDING = ["", "PENDING", "EXPECTED"];

/** A JSON object of an answer. A field can be absent or null. */
type Fields = Record<string, unknown>;

interface Check {
  name: string;
  /** The word of GitHub, or "NOT FOUND" for a check without a result. */
  result: string;
}

interface State {
  state: string;
  mergeable: string;
  head: string;
  /** The newest result of each required check. */
  checks: Check[];
}

interface Options {
  /** The names of the required checks. */
  checks: string[];
  trailer: string;
  /** One "N|subject" for each pull request. */
  specs: string[];
}

/** Reads the options. "-c x" and "-cx" are the same, and "--" ends them. */
export function readOptions(args: string[]): Options {
  const options = { checks: "check", trailer: "" };
  let rest = args;

  while (/^-./.test(rest[0] ?? "") && rest[0] !== "--") {
    const [option = "", next] = rest;
    const letter = option.slice(1, 2);
    const joined = option.slice(2);
    const value = joined || next;

    if (letter !== "c" && letter !== "t") {
      throw new Error(`${scriptName()}: illegal option -- ${letter}`);
    }

    if (value === undefined) {
      throw new Error(
        `${scriptName()}: option requires an argument -- ${letter}`,
      );
    }

    options[letter === "c" ? "checks" : "trailer"] = value;
    rest = rest.slice(joined ? 1 : 2);
  }

  const specs = rest[0] === "--" ? rest.slice(1) : rest;

  if (specs.length === 0) {
    throw new Error(USAGE);
  }

  return { ...options, checks: readNames(options.checks), specs };
}

function readNames(list: string): string[] {
  const names = list.split(",").map((name) => name.trim());

  if (names.includes("")) {
    throw new Error(`${scriptName()}: empty check name in -c "${list}"`);
  }

  return names;
}

/** Reads POLL_SECONDS. An absent or empty value gives 20. */
export function readPollSeconds(text = ""): number {
  if (!/^(\d+(\.\d+)?)?$/.test(text)) {
    throw new Error(`${scriptName()}: POLL_SECONDS is not a number: ${text}`);
  }

  return Number(text || "20");
}

function scriptName(): string {
  return basename(process.argv[1] ?? "merge-loop.ts");
}

/** Divides "N|subject" at the first bar. Without a bar, both are the text. */
function parseSpec(spec: string) {
  const bar = spec.indexOf("|");

  return {
    number: bar < 0 ? spec : spec.slice(0, bar),
    subject: spec.slice(bar + 1),
  };
}

/** Reads the answer of GitHub. An absent list of checks is an empty list. */
export function stateOf(answer: Fields, required: string[]): State {
  const { state, mergeable, headRefOid, statusCheckRollup } = answer;
  const found = (statusCheckRollup ?? []) as Fields[];

  return {
    state: String(state),
    mergeable: String(mergeable),
    head: String(headRefOid).slice(0, 8),
    checks: required.map((name) => {
      const results = found.filter((one) => (one.name ?? one.context) === name);

      return { name, result: newestResult(results) };
    }),
  };
}

/** Of results with the same start, the worst one counts. */
function newestResult(results: Fields[]): string {
  const ordered = results
    .map((one) => ({ start: startOf(one), result: resultOf(one) }))
    .sort((left, right) => {
      return left.start.localeCompare(right.start)
        || severity(left.result) - severity(right.result);
    });

  return ordered.at(-1)?.result ?? "NOT FOUND";
}

/** A workflow has a conclusion, and a commit status has a state. */
function resultOf(check: Fields): string {
  return String(check.conclusion ?? check.state ?? "").toUpperCase()
    || "PENDING";
}

/** A check that waits for its start has the year 1, and it is the newest. */
function startOf(check: Fields): string {
  const start = String(check.startedAt ?? "");
  const waits = PENDING.includes(resultOf(check)) && !/^[1-9]/.test(start);

  return waits ? "9999" : start;
}

function severity(result: string): number {
  if (PASSED.includes(result)) {
    return 0;
  }

  return result === "NOT FOUND" || PENDING.includes(result) ? 1 : 2;
}

/** True if a required check ended and did not pass. */
export function isRed(checks: Check[]): boolean {
  return checks.some((check) => severity(check.result) === 2);
}

/** True if each required check passed. */
export function isGreen(checks: Check[]): boolean {
  return checks.every((check) => severity(check.result) === 0);
}

function describe(checks: Check[]): string {
  return checks.map(({ name, result }) => `${name}=${result}`).join(", ");
}

/** The number of tries between two lines of a wait: one minute or more. */
export function triesPerLine(pollSeconds: number): number {
  return Math.max(1, Math.ceil(60 / pollSeconds));
}

function log(text: string): void {
  console.log(`${new Date().toTimeString().slice(0, 8)} ${text}`);
}

/** Runs gh. stdin is empty and prompts are off, so it cannot wait. */
function gh(
  args: string[],
  stdout: "pipe" | "inherit" | "ignore" = "pipe",
) {
  const prompts = { GIT_TERMINAL_PROMPT: "0", GH_PROMPT_DISABLED: "1" };
  const result = spawnSync("gh", args, {
    env: { ...process.env, ...prompts },
    encoding: "utf8",
    maxBuffer: Number.POSITIVE_INFINITY,
    stdio: ["ignore", stdout, "inherit"],
  });

  return {
    ok: result.status === 0,
    text: (result.stdout ?? "").trim(),
    fault: result.error?.message ?? `exit code ${result.status}`,
  };
}

/** Runs a gh command that must pass, and returns its output. */
function mustRun(args: string[], stdout: "pipe" | "ignore" = "pipe"): string {
  const { ok, text, fault } = gh(args, stdout);

  if (!ok) {
    throw new Error(`gh ${args.slice(0, 3).join(" ")} failed (${fault})`);
  }

  return text;
}

/** Asks for fields of a pull request. */
function view(number: string, fields: string): Fields {
  const text = mustRun(["pr", "view", number, "--json", fields]);

  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`gh pr view ${number} gave an answer that is not JSON`);
  }
}

/** Writes the reason of a stop, and returns its exit code. */
function stop(reason: string, code = 3): number {
  log(`${reason}; stopping`);

  return code;
}

/** Returns the exit code of a pull request that needs no more tries. */
function endOf(number: string, now: State): number | undefined {
  if (now.state === "MERGED") {
    log(`PR ${number} is merged already; skipping`);

    return 0;
  }

  if (now.state === "CLOSED") {
    return stop(`PR ${number} is closed`);
  }

  if (isRed(now.checks)) {
    return stop(`PR ${number} red at ${now.head}: ${describe(now.checks)}`, 2);
  }

  return undefined;
}

/** Polls until a pull request merges or must stop. Returns the exit code. */
function mergeWhenGreen(
  spec: string,
  options: Options,
  pollSeconds: number,
): number {
  const { number, subject } = parseSpec(spec);
  let asked = { head: "", count: 0 };
  let refused = 0;
  let waitsFor = "";

  for (let count = 0; count < TRIES; count += 1) {
    const now = stateOf(view(number, STATE_FIELDS), options.checks);
    const { head, mergeable, checks } = now;
    waitsFor = `${describe(checks)}, mergeable=${mergeable}`;

    const code = endOf(number, now);

    if (code !== undefined) {
      return code;
    }

    if (mergeable === "CONFLICTING" && asked.head !== head) {
      askForRebase(number, head);
      asked = { head, count };
    } else if (mergeable === "CONFLICTING") {
      if (count - asked.count >= REBASE_TRIES) {
        return stop(`PR ${number} still conflicting at ${head}, no rebase`);
      }
    } else if (mergeable === "MERGEABLE" && isGreen(checks)) {
      log(`PR ${number} green at ${head}; merging`);

      if (squash(number, subject, options.trailer)) {
        return checkMerged(number);
      }

      refused += 1;

      if (refused === MERGE_TRIES) {
        return stop(`PR ${number}: GitHub refused ${refused} merges`);
      }
    }

    if (count % triesPerLine(pollSeconds) === 0) {
      log(`PR ${number} waits at ${head}: ${waitsFor}`);
    }

    Bun.sleepSync(pollSeconds * 1000);
  }

  return stop(`PR ${number} not ready after ${TRIES} tries: ${waitsFor}`);
}

function askForRebase(number: string, head: string): void {
  log(`PR ${number} conflicting at ${head}; asking dependabot to rebase`);
  mustRun(["pr", "comment", number, "--body", "@dependabot rebase"], "ignore");
}

function squash(number: string, subject: string, trailer: string): boolean {
  const message = ["--subject", subject, "--body", trailer];
  const { ok } = gh(["pr", "merge", number, "--squash", ...message], "inherit");

  if (ok) {
    log(`merged ${number}`);
  }

  return ok;
}

/** Makes sure that GitHub shows the merge. */
function checkMerged(number: string): number {
  const { state } = view(number, "state");

  return state === "MERGED" ? 0 : stop(`PR ${number} not merged`);
}

/** Merges each pull request in order, and returns the exit code. */
function mergeAll(options: Options, pollSeconds: number): number {
  for (const spec of options.specs) {
    const code = mergeWhenGreen(spec, options, pollSeconds);

    if (code !== 0) {
      return code;
    }
  }

  log("all merged");

  return 0;
}

function main(): number {
  let options: Options;
  let pollSeconds: number;

  try {
    options = readOptions(process.argv.slice(2));
    pollSeconds = readPollSeconds(process.env.POLL_SECONDS);
  } catch (error) {
    console.error((error as Error).message);

    return 1;
  }

  try {
    return mergeAll(options, pollSeconds);
  } catch (error) {
    return stop((error as Error).message);
  }
}

if (import.meta.main) {
  process.exitCode = main();
}
