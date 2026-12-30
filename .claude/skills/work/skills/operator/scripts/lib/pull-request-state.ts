import type { Fields } from "./github.ts";
import { gh } from "./spawn.ts";

const PENDING = [
  "NONE",
  "PENDING",
  "QUEUED",
  "IN_PROGRESS",
  "WAITING",
  "REQUESTED",
  "EXPECTED",
];
const GREEN = ["SUCCESS", "SKIPPED", "NEUTRAL"];

const FIELDS = "headRefOid,mergeable,state,title,statusCheckRollup";

const ESCAPES: Record<string, string> = {
  "\\": "\\\\",
  "\t": "\\t",
  "\n": "\\n",
  "\r": "\\r",
};

export interface PullRequestState {
  sha: string;
  mergeable: string;
  state: string;
  title: string;
  /** The result of each check, with commas between them. */
  checks: string;
}

/** Asks GitHub for a pull request. Each field is empty without an answer. */
export function readState(number: string, repo: string): PullRequestState {
  const { code, text } = gh([
    "pr",
    "view",
    number,
    "--repo",
    repo,
    "--json",
    FIELDS,
  ]);

  return stateOf(code === 0 && text !== "" ? JSON.parse(text) : {});
}

/**
 * Reads the answer of GitHub. An answer without a list of checks says nothing
 * about the pull request, so each field is empty. The next field takes the
 * place of an empty one.
 */
export function stateOf(answer: Fields): PullRequestState {
  const { statusCheckRollup: checks } = answer;
  const cells = Array.isArray(checks)
    ? [
      answer.headRefOid,
      answer.mergeable,
      answer.state,
      answer.title,
      checks.map(resultOf).join(","),
    ]
    : [];

  const [sha = "", mergeable = "", state = "", title = "", results = ""] = cells
    .map(escapeControls)
    .filter((cell) => cell !== "");

  return { sha, mergeable, state, title, checks: results };
}

/** The conclusion of a check that ended, or the status of one that runs. */
function resultOf(check: Fields): string {
  return String(check.conclusion || check.status || "NONE");
}

/** Writes a tab, a line end and a backslash as text, to keep one line. */
function escapeControls(value: unknown): string {
  return String(value ?? "")
    .replace(/[\\\t\n\r]/g, (character) => ESCAPES[character] ?? character);
}

export interface CheckCounts {
  pending: number;
  red: number;
  total: number;
}

/** A result that is not known counts as red. */
export function countChecks(checks: string): CheckCounts {
  const results = checks.split(",").filter((result) => result !== "");
  const pending = results.filter((result) => PENDING.includes(result));
  const green = results.filter((result) => GREEN.includes(result));

  return {
    pending: pending.length,
    red: results.length - pending.length - green.length,
    total: results.length,
  };
}
