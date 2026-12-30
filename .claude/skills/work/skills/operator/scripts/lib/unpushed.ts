import { readdirSync, statSync } from "node:fs";
import { basename } from "node:path";
import { linesOf } from "./lines.ts";
import { compareText } from "./locale.ts";
import { git } from "./spawn.ts";

/** What a checkout has to land. An empty count is a question git refused. */
export interface Checkout {
  branch: string;
  ahead: string;
  /** The commits that the upstream lacks, or "-" without an upstream. */
  unpushed: string;
  dirty: number;
}

/** The folders directly below a folder, in the order of a shell glob. */
export function foldersIn(root: string): string[] {
  let names: string[];

  try {
    names = readdirSync(root);
  } catch {
    return [];
  }

  return names
    .filter((name) => !name.startsWith("."))
    .map((name) => `${root}/${name}`)
    .filter((path) => kindOf(path) === "folder")
    .sort((left, right) => compareText(basename(left), basename(right)));
}

function kindOf(path: string): "folder" | "file" | "other" {
  try {
    const stats = statSync(path);

    return stats.isDirectory() ? "folder" : stats.isFile() ? "file" : "other";
  } catch {
    return "other";
  }
}

/** True for a clone, which has a .git folder, and a worktree, with a file. */
export function isCheckout(path: string): boolean {
  return kindOf(`${path}/.git`) !== "other";
}

/** Reads the state of the checkout in the working folder, after a fetch. */
export function readCheckout(): Checkout {
  quietGit("fetch", "-q", "origin");
  const branch = quietGit("rev-parse", "--abbrev-ref", "HEAD").text;
  const ahead = countSince(defaultBranch());

  const upstream = quietGit(
    "rev-parse",
    "--abbrev-ref",
    "--symbolic-full-name",
    "@{u}",
  ).text;

  return {
    branch,
    ahead,
    unpushed: upstream === "" ? "-" : countSince(upstream),
    dirty: linesOf(quietGit("status", "--short").text).length,
  };
}

function defaultBranch(): string {
  const head = quietGit(
    "symbolic-ref",
    "-q",
    "--short",
    "refs/remotes/origin/HEAD",
  );

  return head.code === 0 ? head.text : "origin/main";
}

function countSince(ref: string): string {
  return quietGit("rev-list", "--count", `${ref}..HEAD`).text;
}

function quietGit(...args: string[]): { code: number; text: string } {
  return git(args, { stderr: "ignore" });
}

/** True if a checkout has no commits to land and a clean tree. */
export function isLanded(checkout: Checkout): boolean {
  if (checkout.dirty !== 0) {
    return false;
  }

  return checkout.unpushed === "0"
    || (checkout.unpushed === "-" && checkout.ahead === "0");
}
