#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * Serial Dependabot merge loop. Merges the given PRs in order; after each
 * merge the rest usually turn CONFLICTING on the lockfile, so it asks
 * Dependabot to rebase (once per head SHA) and waits for the required checks
 * to pass before merging.
 *
 * usage: merge-loop.ts [-c check1,check2] [-t "trailer line"] "N|subject" ...
 *   -c  comma-separated names of the checks that must be SUCCESS
 *       (statusCheckRollup .name for GitHub Actions, .context for commit
 *       statuses). Default: "check".
 *   -t  squash body, normally a single Co-authored-by trailer. Default: empty.
 *
 * Run from inside the repository. Needs gh with merge rights. Stops at the
 * first PR whose checks fail or that cannot be merged; exit code 2 = red
 * checks, 3 = other. POLL_SECONDS (20) is the time between two questions.
 */
import { spawnSync } from "node:child_process";
import { basename } from "node:path";

const USAGE =
  'usage: merge-loop.ts [-c checks] [-t trailer] "N|subject" ...';
const TRIES = 180;

const STATE_FIELDS = "mergeable,headRefOid,statusCheckRollup";

/** A JSON object of an answer. A field can be absent or null. */
type Fields = Record<string, unknown>;

interface State {
  mergeable: string;
  head: string;
  /** "<check>=<result>" for each required check, with commas between them. */
  checks: string;
}

interface Options {
  checks: string;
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

  return { ...options, specs };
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

/**
 * Reads the answer of GitHub. The results have the order of the required
 * checks. An answer without a list of checks gives empty texts.
 */
export function stateOf(answer: Fields, required: string): State {
  const { mergeable, headRefOid, statusCheckRollup: found } = answer;

  if (!Array.isArray(found)) {
    return { mergeable: "", head: "", checks: "" };
  }

  const names = required === "" ? [] : required.split(",");
  const results = names.flatMap((name) => {
    return found
      .filter((check: Fields) => (check.name ?? check.context) === name)
      .map((check: Fields) => `${name}=${resultOf(check)}`);
  });

  return {
    mergeable: String(mergeable ?? null),
    head: String(headRefOid ?? null).slice(0, 8),
    checks: results.join(","),
  };
}

/** A workflow has a conclusion, and a commit status has a state. */
function resultOf(check: Fields): unknown {
  return check.conclusion ?? check.state ?? "PENDING";
}

/** True if a required check, by its state or its name, reports a fault. */
export function isRed(checks: string): boolean {
  return /failure|error|cancelled/i.test(checks);
}

/** True if there is one successful result for each required check. */
export function isGreen(checks: string, required: string): boolean {
  const passed = checks.split(",").filter((check) => /=success$/i.test(check));

  return passed.length === required.split(",").length;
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
  };
}

/** Asks for fields of a pull request. Without an answer there are none. */
function view(number: string, fields: string): Fields {
  const { ok, text } = gh(["pr", "view", number, "--json", fields]);

  return ok && text !== "" ? JSON.parse(text) : {};
}

/** Polls until a pull request merges or the tries end. False if it is red. */
function mergeWhenGreen(
  number: string,
  subject: string,
  options: Options,
): boolean {
  const pollSeconds = Number(process.env.POLL_SECONDS || "20");
  let askedAt = "";

  for (let count = 0; count < TRIES; count += 1) {
    const { mergeable, head, checks } = stateOf(
      view(number, STATE_FIELDS),
      options.checks,
    );

    if (mergeable === "CONFLICTING" && askedAt !== head) {
      log(`PR ${number} conflicting at ${head}; asking dependabot to rebase`);
      gh(["pr", "comment", number, "--body", "@dependabot rebase"], "ignore");
      askedAt = head;
    } else if (mergeable === "MERGEABLE" && isRed(checks)) {
      log(`PR ${number} red at ${head}: ${checks}; stopping`);

      return false;
    } else if (mergeable === "MERGEABLE" && isGreen(checks, options.checks)) {
      log(`PR ${number} green at ${head}; merging`);

      if (squash(number, subject, options.trailer)) {
        return true;
      }
    }

    Bun.sleepSync(pollSeconds * 1000);
  }

  return true;
}

function squash(number: string, subject: string, trailer: string): boolean {
  const message = ["--subject", subject, "--body", trailer];
  const { ok } = gh(["pr", "merge", number, "--squash", ...message], "inherit");

  if (ok) {
    log(`merged ${number}`);
  }

  return ok;
}

/** Merges each pull request in order, and returns the exit code. */
function mergeAll(options: Options): number {
  for (const spec of options.specs) {
    const { number, subject } = parseSpec(spec);

    if (!mergeWhenGreen(number, subject, options)) {
      return 2;
    }

    if (view(number, "state").state !== "MERGED") {
      log(`PR ${number} not merged; stopping`);

      return 3;
    }
  }

  log("all merged");

  return 0;
}

function main(): number {
  let options: Options;

  try {
    options = readOptions(process.argv.slice(2));
  } catch (error) {
    console.error((error as Error).message);

    return 1;
  }

  return mergeAll(options);
}

if (import.meta.main) {
  process.exitCode = main();
}
