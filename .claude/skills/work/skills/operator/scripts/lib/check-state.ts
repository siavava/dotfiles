import type { Fields } from "./github.ts";

export type CheckState = "green" | "red" | "pending";

const GREEN = ["SUCCESS", "SKIPPED", "NEUTRAL"];
const PENDING = ["", "PENDING", "EXPECTED"];

/**
 * The state of one entry of `statusCheckRollup`. A check run has a conclusion
 * when it ends. A commit status has a `state` and no conclusion. An end that is
 * not known is red. The name of a check has no effect.
 */
export function checkState(check: Fields): CheckState {
  const end = String(check.conclusion || check.state || "").toUpperCase();

  if (GREEN.includes(end)) {
    return "green";
  }

  return PENDING.includes(end) ? "pending" : "red";
}

/** The word that GitHub gives for a check, for a message. */
export function checkLabel(check: Fields): string {
  return String(check.conclusion || check.state || check.status || "NONE");
}

export interface CheckCounts {
  pending: number;
  red: number;
  total: number;
}

export function countChecks(checks: Fields[]): CheckCounts {
  const states = checks.map(checkState);

  return {
    pending: states.filter((state) => state === "pending").length,
    red: states.filter((state) => state === "red").length,
    total: states.length,
  };
}
