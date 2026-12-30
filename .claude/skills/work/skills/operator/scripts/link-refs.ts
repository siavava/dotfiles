#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * Turn a backticked reference to a markdown file that exists in the repo
 * into a link to it: `evals.md` becomes [`evals.md`](evals.md), and
 * `design/cli/README.md` becomes a link relative to the referring file.
 * Fenced code and references already inside a link are left alone.
 *
 * usage: link-refs.ts <repo root> <file>...
 */
import { runMain } from '@skills/common/output'
import { usage } from '@skills/common/usage'

import { linkFile } from '#link-refs'

function main(): void {
  const [root, ...files] = process.argv.slice(2)

  if (!root) {
    usage()
  }

  files.forEach(file => linkFile(file, root))
}

if (import.meta.main) {
  await runMain(main)
}
