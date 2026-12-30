import { join } from "node:path";
import { run, TIMED_OUT } from "./spawn.ts";

const SCRIPT = join(import.meta.dir, "..", "stall.ts");
const LIMIT = 60_000;
const STALL_SECONDS = 600;

/**
 * Says why the session of a worktree needs a look, or nothing. The check is a
 * child process, because only then a time limit can end it.
 */
export function checkStall(path: string, limit = LIMIT): string | undefined {
  if (path === "") {
    return "no worktree path";
  }

  const { code, text } = run(
    process.execPath,
    ["--no-env-file", "--config=/dev/null", SCRIPT, path],
    { limit, stderr: "ignore" },
  );

  if (code === TIMED_OUT) {
    return `the stall check took over ${limit / 1000} seconds`;
  }

  return code === 0 ? stallFault(text) : "the transcript is not readable";
}

/** Says why a stall report needs a look, or nothing. */
export function stallFault(report: string): string | undefined {
  const age = Number(/(?:^|\s)(\d+)s$/.exec(report)?.[1] ?? 0);

  if (report !== "no transcript" && age <= STALL_SECONDS) {
    return undefined;
  }

  return report.startsWith("ok") ? `idle ${age}s` : report;
}
