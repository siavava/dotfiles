/** `worktree.ts make`: new worktrees for packages. */
import { useRepo, type Config, type RepoInUse } from './config.ts'
import { freeGib } from './disk.ts'
import { fetchOrigin, gitCode, gitText } from './git.ts'
import { terminal } from './output.ts'
import { checkSlug } from './slug.ts'
import { inSubshell, Stop } from './stop.ts'
import { firstLine, linesOf, shellWords, sortUnique } from './text.ts'
import { makeFolders } from './worktree-files.ts'

/** A worktree to make. An empty start means the base branch on origin. */
export interface NewWorktree {
  slug: string
  start: string
}

/** Reads `<repo>:<slug>[:<start>]`. The start can hold more colons. */
export function parseItem(item: string): NewWorktree {
  const [, slug = '', ...rest] = firstLine(item).split(':')
  const start = rest.join(':')

  // One colon at the end goes away when no other one is before it.
  return { slug, start: start.replace(/^([^:]*):$/, '$1') }
}

/** Returns the repositories that the items name, each one time. */
export function repoNames(items: readonly string[]): string[] {
  const firsts = items
    .flatMap(item => item.split('\n'))
    .map(line => line.split(':', 1)[0] ?? '')

  return sortUnique(firsts).flatMap(shellWords)
}

/**
 * Tells if there is less free space than the floor. A number with a fraction or
 * an unknown free space gives a warning and no stop.
 */
export function isBelowFloor(free: number, floor: number): boolean {
  const odd = [free, floor].find(value => !Number.isInteger(value))

  if (odd !== undefined) {
    const text = Number.isNaN(odd) ? '' : String(odd)
    terminal.warn(`[: ${text}: integer expression expected`)
    return false
  }

  return free < floor
}

/**
 * The clone of a submodule holds its own core.worktree, and a new worktree
 * shows each file as deleted until it has one too.
 */
async function pinWorktree(folder: string): Promise<void> {
  await gitCode(folder, 'config', 'extensions.worktreeConfig', 'true')
  await gitCode(folder, 'config', '--worktree', 'core.worktree', folder)
}

/** Makes one worktree and prints its commit. Returns false when git refuses. */
async function makeOne(
  config: Config,
  repo: RepoInUse,
  { slug, start }: NewWorktree,
): Promise<boolean> {
  checkSlug(slug)
  const folder = `${config.worktrees}/${slug}/${repo.name}`
  makeFolders(`${config.worktrees}/${slug}`)

  const code = await gitCode(
    repo.clone,
    'worktree',
    'add',
    '-q',
    '--no-track',
    '-b',
    slug,
    folder,
    start || `origin/${repo.base}`,
  )

  if (code !== 0) {
    terminal.say(`FAILED ${slug}/${repo.name}`)
    return false
  }

  if (repo.pin_worktree) {
    await pinWorktree(folder)
  }

  const commit = await gitText(folder, 'log', '-1', '--format=%h')
  const dirty = linesOf(await gitText(folder, 'status', '--porcelain')).length
  terminal.say(`${slug}/${repo.name} at ${commit} dirty=${dirty}`)
  return true
}

/** Makes the worktrees of one repository in turn. */
async function makeInRepo(
  config: Config,
  name: string,
  items: readonly string[],
): Promise<number> {
  const repo = useRepo(config, name)

  if (!await fetchOrigin(repo.clone)) {
    return 1
  }

  let bad = 0

  for (const item of items.filter(text => text.startsWith(`${name}:`))) {
    if (!await makeOne(config, repo, parseItem(item))) {
      bad = 1
    }
  }

  return bad
}

/**
 * Makes one worktree for each item. Repositories run side by side, and a stop
 * in one does not end the others. Returns the exit code.
 */
export async function makeAll(
  config: Config,
  items: readonly string[],
): Promise<number> {
  const free = freeGib(config.disk_path)

  if (isBelowFloor(free, config.min_free_gib)) {
    throw new Stop(
      1,
      `STOP: ${free} GiB free, and the floor is ${config.min_free_gib}`,
    )
  }

  const codes = await Promise.all(repoNames(items).map(
    name => inSubshell(() => makeInRepo(config, name, items)),
  ))

  return codes.some(code => code !== 0) ? 1 : 0
}
