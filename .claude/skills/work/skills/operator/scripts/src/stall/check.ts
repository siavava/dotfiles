/** The look of the ledger at the session of a worktree. */
import { join } from 'node:path'

import { ranTooLong, run } from '@skills/common/process'
import { chomp } from '@skills/common/text'

const SCRIPT = join(import.meta.dir, '../../stall.ts')
/** Seconds that one check can take. */
const LIMIT = 60
const STALL_SECONDS = 600

/**
 * Says why the session of a worktree needs a look, or nothing. The check is a
 * child process, because only then a time limit can end it.
 */
export async function checkStall(
  path: string,
  limit = LIMIT,
): Promise<string | undefined> {
  if (path === '') {
    return 'no worktree path'
  }

  const { code, stdout } = await run(
    [process.execPath, '--no-env-file', '--config=/dev/null', SCRIPT, path],
    { seconds: limit, stderr: 'drop' },
  )

  if (ranTooLong(code)) {
    return `the stall check took over ${limit} seconds`
  }

  return code === 0 ? stallFault(chomp(stdout)) : 'the transcript is not readable'
}

/** Says why a stall report needs a look, or nothing. */
export function stallFault(report: string): string | undefined {
  const age = Number(/(?:^|\s)(\d+)s$/.exec(report)?.[1] ?? 0)

  if (report !== 'no transcript' && age <= STALL_SECONDS) {
    return undefined
  }

  return report.startsWith('ok') ? `idle ${age}s` : report
}
