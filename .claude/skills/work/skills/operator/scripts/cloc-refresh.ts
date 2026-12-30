#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * Refresh one checkout's .cloc the way the monorepo's scripts/cloc.sh does:
 * two header lines, then cloc over the git-tracked tree with lockfiles matched
 * out by name. Run it in a nested checkout that has no monorepo root above it.
 *
 * usage: cloc-refresh.ts <checkout> <name>
 */
import { runMain, terminal } from '@skills/common/output'
import { usage } from '@skills/common/usage'

import { writeInventory } from '#cloc'
import { enterFolder } from '#folder'

async function main(): Promise<number> {
  const [checkout, name] = process.argv.slice(2)

  if (!checkout || !name) {
    usage()
  }

  enterFolder(checkout)
  const code = await writeInventory(name)

  if (code === 0) {
    terminal.say(`wrote ${name}/.cloc`)
  }

  return code
}

if (import.meta.main) {
  await runMain(main)
}
