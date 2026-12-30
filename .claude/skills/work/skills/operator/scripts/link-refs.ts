#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * Turn a backticked reference to a markdown file that exists in the repo
 * into a link to it: `evals.md` becomes [`evals.md`](evals.md), and
 * `design/cli/README.md` becomes a link relative to the referring file.
 * Fenced code and references already inside a link are left alone.
 *
 * usage: link-refs.ts <repo root> <file>...
 */
import { readFileSync, writeFileSync } from "node:fs";
import { linkReferences } from "./lib/markdown-links.ts";
import { runScript, Stop } from "./lib/stop.ts";
import { errorName, errorNumber, errorText } from "./lib/system-error.ts";

const USAGE = "usage: link-refs.ts <repo root> <file>...";

runScript((args) => {
  const [root, ...files] = args;

  if (!root || root === "0") {
    throw new Stop(255, USAGE);
  }

  for (const file of files) {
    linkFile(file, root);
  }

  return 0;
});

function linkFile(file: string, root: string): void {
  const { text, count } = linkReferences(readBytes(file), file, root);

  if (count === 0) {
    return;
  }

  try {
    writeFileSync(file, text, "latin1");
  } catch (error) {
    throw fileFault(file, error);
  }

  console.log(`${file}: ${count}`);
}

/** Reads a file with one character for each byte. A folder has no text. */
function readBytes(file: string): string {
  try {
    return readFileSync(file, "latin1");
  } catch (error) {
    if (errorName(error) === "EISDIR") {
      return "";
    }

    throw fileFault(file, error);
  }
}

function fileFault(file: string, error: unknown): Stop {
  return new Stop(errorNumber(error), `${file}: ${errorText(error)}`);
}
