/** The calls of git. */
import { secondsFrom } from '../numbers/index.ts'
import { chomp } from '../text/index.ts'
import { run, type RunOptions, type RunResult } from './run.ts'

/** Runs git with no limit of time, for work in the local repository. */
export function git(
  args: readonly string[],
  options: RunOptions = {},
): Promise<RunResult> {
  return run(['git', ...args], options)
}

/**
 * Runs git with a limit of 120 seconds, for a fetch or a merge commit, which
 * can also wait for a signature. `options.seconds` comes first, then
 * GIT_SECONDS.
 */
export function gitInTime(
  args: readonly string[],
  options: RunOptions = {},
): Promise<RunResult> {
  const seconds = options.seconds ?? secondsFrom('GIT_SECONDS', 120)
  return run(['git', ...args], { ...options, seconds })
}

/**
 * Returns what git prints, without the line ends at its end. With
 * `rev-parse --verify -q` an empty text means that git found nothing.
 */
export async function gitText(folder: string, ...args: string[]): Promise<string> {
  return chomp((await git(['-C', folder, ...args])).stdout)
}

/** Runs git with its output on the terminal, and returns the exit code. */
export async function gitCode(folder: string, ...args: string[]): Promise<number> {
  return (await git(['-C', folder, ...args], { stdout: 'inherit' })).code
}

/** Tells if a commit is in the history of another one. */
export async function isAncestor(
  folder: string,
  commit: string,
  of: string,
): Promise<boolean> {
  return await gitCode(folder, 'merge-base', '--is-ancestor', commit, of) === 0
}

/** Fetches origin, and tells if git got an answer. */
export async function fetchOrigin(
  folder: string,
  options: RunOptions = { stdout: 'inherit' },
  ...more: string[]
): Promise<boolean> {
  const { code } = await gitInTime(
    ['-C', folder, 'fetch', '-q', 'origin', ...more],
    options,
  )

  return code === 0
}
