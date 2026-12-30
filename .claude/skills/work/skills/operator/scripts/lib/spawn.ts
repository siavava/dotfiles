import { spawnSync } from "node:child_process";
import type { StdioOptions } from "node:child_process";
import { constants } from "node:os";
import { scriptName } from "./stop.ts";

/** The exit code of a program that a time limit ended. */
export const TIMED_OUT = 124;

const NOT_FOUND = 127;

export interface RunOptions {
  /** "inherit" (the default) shows stderr. "ignore" drops it. */
  stderr?: "inherit" | "ignore";
  /** The time limit in milliseconds. The end is a TERM signal. */
  limit?: number;
  /** latin1 keeps each byte of the output as one character. */
  encoding?: "utf8" | "latin1";
  /** The working folder, in place of that of the script. */
  cwd?: string;
  /** File descriptor for stdout, in place of the result. */
  stdoutTo?: number;
  /** File descriptor for stderr. */
  stderrTo?: number;
}

export interface Result {
  code: number;
  /** The output without its last newlines. */
  text: string;
}

/**
 * Runs a program without a shell. stdin is empty and the prompts of git and gh
 * are off, so no call can wait for an answer of a person.
 */
export function run(
  program: string,
  args: string[],
  options: RunOptions = {},
): Result {
  const result = spawnSync(program, args, {
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GH_PROMPT_DISABLED: "1" },
    encoding: options.encoding ?? "utf8",
    maxBuffer: Number.POSITIVE_INFINITY,
    stdio: streams(options),
    timeout: options.limit,
    cwd: options.cwd,
  });

  const code = exitCode(result);

  if (code === NOT_FOUND && result.error && options.stderr !== "ignore") {
    console.error(`${scriptName()}: ${program}: command not found`);
  }

  return {
    code,
    text: trimNewlines(result.stdout ?? ""),
  };
}

export function git(args: string[], options?: RunOptions): Result {
  return run("git", args, options);
}

export function gh(args: string[], options?: RunOptions): Result {
  return run("gh", args, options);
}

/** Removes the newlines at the end. */
export function trimNewlines(text: string): string {
  return text.replace(/\n+$/, "");
}

function streams(options: RunOptions): StdioOptions {
  return [
    "ignore",
    options.stdoutTo ?? "pipe",
    options.stderrTo ?? options.stderr ?? "inherit",
  ];
}

interface Ending {
  status: number | null;
  signal: NodeJS.Signals | null;
  error?: Error;
}

function exitCode(ending: Ending): number {
  const reason = ending.error && "code" in ending.error
    ? ending.error.code
    : undefined;

  if (reason === "ETIMEDOUT") {
    return TIMED_OUT;
  }

  if (reason === "ENOENT") {
    return NOT_FOUND;
  }

  if (ending.signal) {
    return 128 + constants.signals[ending.signal];
  }

  return ending.status ?? 1;
}
