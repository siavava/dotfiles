/** Git commands that more than one script runs in a folder. */
import { chomp, git, gitInTime, type RunOptions } from './run.ts'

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
