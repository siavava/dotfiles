#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * Print a <details> Files block from `git diff --name-status` output on stdin.
 *
 * usage: git diff --name-status origin/main...HEAD | files-block.ts
 */
import { readFileSync } from "node:fs";
import { filesBlock } from "./lib/files-block.ts";
import { runScript } from "./lib/stop.ts";

runScript(() => {
  // latin1 keeps each byte of a file name.
  const status = readFileSync(0, "latin1");
  process.stdout.write(Buffer.from(filesBlock(status), "latin1"));

  return 0;
});
