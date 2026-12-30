#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * Print a <details> Files block from `git diff --name-status` output on stdin.
 *
 * usage: git diff --name-status origin/main...HEAD | files-block.ts
 */
import { readFileSync } from 'node:fs'

import { runMain, writeBytes } from '@skills/common/output'

import { filesBlock } from '#files-block'

function main(): void {
  // latin1 keeps each byte of a file name.
  const status = readFileSync(0, 'latin1')
  writeBytes(Buffer.from(filesBlock(status), 'latin1'))
}

if (import.meta.main) {
  await runMain(main)
}
