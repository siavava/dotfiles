import { checkLabel, countChecks } from "./check-state.ts";
import type { CheckCounts } from "./check-state.ts";
import { askGithub } from "./github.ts";
import type { Fields } from "./github.ts";

const FIELDS = "headRefOid,mergeable,state,title,statusCheckRollup";

const ESCAPES: Record<string, string> = {
  "\t": "\\t",
  "\n": "\\n",
  "\r": "\\r",
};

export interface PullRequestState {
  sha: string;
  mergeable: string;
  state: string;
  title: string;
  /** The result of each check, with commas between them, for a message. */
  checks: string;
  counts: CheckCounts;
}

/** Asks GitHub for a pull request. */
export function readState(number: string, repo: string): PullRequestState {
  const args = ["pr", "view", number, "--repo", repo, "--json", FIELDS];

  return stateOf(askGithub(args));
}

/**
 * Reads the answer of GitHub. An answer without a list of checks says nothing
 * about the pull request, so each field is empty.
 */
export function stateOf(answer: Fields): PullRequestState {
  const known = Array.isArray(answer.statusCheckRollup);
  const checks = known ? answer.statusCheckRollup as Fields[] : [];
  const field = (name: string) => known ? oneLine(answer[name]) : "";

  return {
    sha: field("headRefOid"),
    mergeable: field("mergeable"),
    state: field("state"),
    title: field("title"),
    checks: checks.map(checkLabel).join(","),
    counts: countChecks(checks),
  };
}

/** Writes a tab and a line end as text, to keep one line. */
function oneLine(value: unknown): string {
  return String(value ?? "")
    .replace(/[\t\n\r]/g, (character) => ESCAPES[character] ?? character);
}
