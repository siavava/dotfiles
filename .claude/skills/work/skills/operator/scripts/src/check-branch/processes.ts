/** The processes that a session left behind. */
import { run } from '@skills/common/process'
import { firstPart, linesOf } from '@skills/common/text'

import type { Report } from './report.ts'

const SHOWN = 5
const WIDTH = 160

/**
 * The processes that name a worktree, from the lines of `ps`. This check and a
 * search for the worktree name it too, so they do not count.
 */
export function processesOf(worktree: string, lines: string[]): string[] {
  return lines
    .filter(line => line.includes(worktree))
    .filter(line => !line.includes('grep') && !line.includes('check-branch'))
    .slice(0, SHOWN)
    .map(line => firstPart(line, WIDTH))
}

export async function checkProcesses(
  report: Report,
  worktree: string,
): Promise<void> {
  const { stdout } = await run(['ps', '-eo', 'pid,command'])
  const left = processesOf(worktree, linesOf(stdout))

  if (left.length > 0) {
    report.fail('processes that name the worktree:')
    report.detail(left)
  } else {
    report.ok('no process names the worktree')
  }
}
