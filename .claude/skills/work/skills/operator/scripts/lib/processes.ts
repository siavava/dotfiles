import { indent, linesOf } from "./lines.ts";
import type { Report } from "./report.ts";
import { run } from "./spawn.ts";

const SHOWN = 5;
const WIDTH = 160;

/**
 * The processes that name a worktree, from the lines of `ps`. This check and a
 * search for the worktree name it too, so they do not count.
 */
export function processesOf(worktree: string, lines: string[]): string[] {
  return lines
    .filter((line) => line.includes(worktree))
    .filter((line) => !line.includes("grep") && !line.includes("check-branch"))
    .slice(0, SHOWN)
    .map((line) => [...line].slice(0, WIDTH).join(""));
}

export function checkProcesses(report: Report, worktree: string): void {
  const { text } = run("ps", ["-eo", "pid,command"]);
  const left = processesOf(worktree, linesOf(text));

  if (left.length > 0) {
    report.fail("processes that name the worktree:");
    console.log(indent(left));
  } else {
    report.ok("no process names the worktree");
  }
}
