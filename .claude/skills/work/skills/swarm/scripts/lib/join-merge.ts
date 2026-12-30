/** The merge commits of `join.ts`, in the worktree of the join or package. */
import type { Config, RepoInUse } from './config.ts'
import { fetchOrigin, gitText, isAncestor } from './git.ts'
import { terminal } from './output.ts'
import { gitInTime } from './run.ts'
import { Stop } from './stop.ts'
import { eachWith, linesOf } from './text.ts'

/** What one call of `join.ts` works on. */
export interface Join {
  config: Config
  repo: RepoInUse
  slug: string
  /** The worktree, `<worktrees>/<slug>/<repo>`. */
  tree: string
}

/** Stops the script with a reason. */
export function stop(why: string): never {
  throw new Stop(1, `STOP: ${why}`)
}

/** Returns the values of one call. */
export function joinOf(config: Config, repo: RepoInUse, slug: string): Join {
  return { config, repo, slug, tree: `${config.worktrees}/${slug}/${repo.name}` }
}

/** Stops when the worktree holds a change that no commit has. */
export async function requireClean(tree: string, why: string): Promise<void> {
  if (await gitText(tree, 'status', '--porcelain') !== '') {
    stop(why)
  }
}

/** Fetches origin, or stops. */
export async function requireFetch(folder: string): Promise<void> {
  if (!await fetchOrigin(folder)) {
    stop('git fetch failed')
  }
}

/** Makes a merge commit and returns the exit code of git. */
export async function mergeCommit(
  { config, tree }: Join,
  subject: string,
  commit: string,
  options: readonly string[] = [],
): Promise<number> {
  const message = `${config.merge_prefix}${subject}`
  const { code } = await gitInTime(
    ['-C', tree, 'merge', '-q', ...options, '--no-edit', '-m', message, commit],
    { stdout: 'inherit' },
  )

  return code
}

/** Merges a commit that HEAD does not hold. Stops at a conflict. */
export async function take(
  join: Join,
  name: string,
  commit: string,
): Promise<void> {
  const { tree, slug } = join

  if (await isAncestor(tree, commit, 'HEAD')) {
    return
  }

  if (await mergeCommit(join, `merge ${name} into ${slug}`, commit) === 0) {
    return
  }

  const files = await gitText(tree, 'diff', '--name-only', '--diff-filter=U')
  terminal.say(`CONFLICT with ${name} in: ${eachWith(linesOf(files), ' ')}`)
  throw new Stop(1, 'Resolve and commit, then run the same line again.')
}
