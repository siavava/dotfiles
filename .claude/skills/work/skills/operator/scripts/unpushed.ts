#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * List every git checkout in a folder that has commits ahead of its remote's
 * default branch, commits its upstream lacks, or a dirty tree. The folder
 * itself counts, as ".", and so does each folder up to six levels below it.
 * Prints nothing for checkouts with nothing to land.
 *
 * usage: unpushed.ts <folder> [<checkout name> ...]
 * With names, only checkouts whose folder has one of these names count.
 *
 * A folder or checkout that cannot be read, or whose origin does not answer,
 * gives a line "<path> FAULT <reason>" and the exit code 1. The search does not
 * enter node_modules or .git. It follows a link only directly below the folder.
 */
import { basename, relative, resolve } from "node:path";
import { required } from "./lib/arguments.ts";
import { runScript } from "./lib/stop.ts";
import { findCheckouts, isLanded, readCheckout } from "./lib/unpushed.ts";
import type { Place } from "./lib/unpushed.ts";

runScript((args) => {
  const root = resolve(required(args[0], "1", "worktrees dir"));
  const names = args.slice(1);
  let code = 0;

  for (const place of findCheckouts(root)) {
    if (!isWanted(place, names)) {
      continue;
    }

    const line = lineOf(place);

    if (line !== "") {
      console.log(`${relative(root, place.path) || "."} ${line}`);
    }

    if (line.startsWith("FAULT")) {
      code = 1;
    }
  }

  return code;
});

/** A folder that cannot be read can hold a checkout with any name. */
function isWanted({ path, fault }: Place, names: string[]): boolean {
  return fault !== undefined
    || names.length === 0
    || names.includes(basename(path));
}

/** Says what a checkout has to land or why it is not known, or nothing. */
function lineOf({ path, fault }: Place): string {
  if (fault !== undefined) {
    return `FAULT ${fault}`;
  }

  try {
    return landingText(path);
  } catch (error) {
    return `FAULT ${error instanceof Error ? error.message : String(error)}`;
  }
}

function landingText(path: string): string {
  const checkout = readCheckout(path);

  if (isLanded(checkout)) {
    return checkout.fetched ? "" : "FAULT origin gave no answer to a fetch";
  }

  const { branch, ahead, unpushed, dirty } = checkout;

  return `${branch} ahead-of-main=${ahead} unpushed=${unpushed} dirty=${dirty}`;
}
