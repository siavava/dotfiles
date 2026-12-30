#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * Refresh one checkout's .cloc the way the monorepo's scripts/cloc.sh does:
 * two header lines, then cloc over the git-tracked tree with lockfiles matched
 * out by name. Run it in a nested checkout that has no monorepo root above it.
 *
 * usage: cloc-refresh.ts <checkout> <name>
 */
import { closeSync, openSync, writeSync } from "node:fs";
import { enterFolder, required } from "./lib/arguments.ts";
import { run } from "./lib/spawn.ts";
import { runScript } from "./lib/stop.ts";

const GENERATED = "^(bun\\.lock|package-lock\\.json|yarn\\.lock"
  + "|pnpm-lock\\.yaml|Cargo\\.lock)$";

runScript((args) => {
  const checkout = required(args[0], "1", "checkout path");
  const name = required(args[1], "2", "repo name, as the header prints it");
  enterFolder(checkout, 1);

  const code = writeInventory(name);

  if (code === 0) {
    console.log(`wrote ${name}/.cloc`);
  }

  return code;
});

/** Writes .cloc and returns the exit code of cloc. */
function writeInventory(name: string): number {
  const file = openSync(".cloc", "w");
  writeSync(
    file,
    `# ${name} — source inventory\n`
      + "# Regenerate with: make cloc   (never edit by hand)\n\n",
  );

  const { code } = run(
    "cloc",
    [
      "--vcs=git",
      "--quiet",
      "--hide-rate",
      `--not-match-f=${GENERATED}`,
      ".",
    ],
    { stdoutTo: file },
  );
  closeSync(file);

  return code;
}
