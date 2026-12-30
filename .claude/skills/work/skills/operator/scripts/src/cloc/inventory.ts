/** The `.cloc` file of a checkout. */
import { closeSync, openSync, writeSync } from 'node:fs'

import { run } from '@skills/common/process'

const GENERATED = '^(bun\\.lock|package-lock\\.json|yarn\\.lock'
  + '|pnpm-lock\\.yaml|Cargo\\.lock)$'

/** Writes .cloc and returns the exit code of cloc. */
export async function writeInventory(name: string): Promise<number> {
  const file = openSync('.cloc', 'w')
  writeSync(
    file,
    `# ${name} — source inventory\n`
      + '# Regenerate with: make cloc   (never edit by hand)\n\n',
  )

  const { code } = await run([
    'cloc',
    '--vcs=git',
    '--quiet',
    '--hide-rate',
    `--not-match-f=${GENERATED}`,
    '.',
  ], { stdout: file })
  closeSync(file)

  return code
}
