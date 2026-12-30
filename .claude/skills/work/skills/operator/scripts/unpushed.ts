#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * List every checkout under a worktrees directory that has commits ahead of
 * its remote's default branch, commits its upstream lacks, or a dirty tree.
 * Prints nothing for checkouts with nothing to land.
 *
 * usage: unpushed.ts <worktrees-dir> [<nested checkout name> ...]
 * Default nested names: platform server core cli e2e mac coming-soon docs
 * literal-blog literal-landing.
 */
import { basename } from "node:path";
import { required } from "./lib/arguments.ts";
import { runScript } from "./lib/stop.ts";
import {
  foldersIn,
  isCheckout,
  isLanded,
  readCheckout,
} from "./lib/unpushed.ts";

const NAMES = [
  "platform",
  "server",
  "core",
  "cli",
  "e2e",
  "mac",
  "coming-soon",
  "docs",
  "literal-blog",
  "literal-landing",
];

runScript((args) => {
  const root = required(args[0], "1", "worktrees dir");
  const names = args.length > 1 ? args.slice(1) : NAMES;

  for (const folder of foldersIn(root)) {
    for (const name of names) {
      showCheckout(folder, name);
    }
  }

  return 0;
});

/**
 * Prints one checkout if it has something to land. The working folder changes
 * to the checkout and stays there, so a relative root finds only the first.
 */
function showCheckout(folder: string, name: string): void {
  const path = `${folder}/${name}`;

  if (!isCheckout(path) || !enter(path)) {
    return;
  }

  const checkout = readCheckout();

  if (isLanded(checkout)) {
    return;
  }

  const { branch, ahead, unpushed, dirty } = checkout;
  console.log(
    `${basename(folder)}/${name} ${branch} ahead-of-main=${ahead}`
      + ` unpushed=${unpushed} dirty=${dirty}`,
  );
}

function enter(path: string): boolean {
  try {
    process.chdir(path);

    return true;
  } catch {
    return false;
  }
}
