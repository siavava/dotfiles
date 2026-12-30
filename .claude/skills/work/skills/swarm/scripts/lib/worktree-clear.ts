/** `worktree.ts clear`: a finished package goes to the trash. */
import { existsSync, readdirSync } from 'node:fs'

import { noAgentWorks } from './agents-answer.ts'
import { useRepo, wordsOf, type Config, type RepoInUse } from './config.ts'
import { isFolder } from './files.ts'
import { gitCode, gitText, isAncestor } from './git.ts'
import { terminal } from './output.ts'
import { chomp, git } from './run.ts'
import { checkSlug } from './slug.ts'
import { inSubshell, Stop } from './stop.ts'
import { eachWith, sortUnique } from './text.ts'
import { makeFolders, movePath } from './worktree-files.ts'

/** A finished package. */
export interface Finished {
  /** The name of the repository. */
  repo: string
  slug: string
  /** The pull request, or a word such as `solo` or `join`. */
  id: string
  /** The commit that merged, or the last commit that was read. */
  head: string
}

/** The places of a finished package. */
interface Place {
  config: Config
  repo: RepoInUse
  slug: string
  id: string
  /** The folder of the package, `<worktrees>/<slug>`. */
  folder: string
  /** Its worktree, `<worktrees>/<slug>/<repo>`. */
  tree: string
  /** The full name of its local branch. */
  branch: string
}

/** Stops the removal of a package. */
function keep(slug: string, why: string): never {
  throw new Stop(1, `KEPT ${slug}: ${why}`)
}

/** Tells if a path that git ignores is build output, so that it can go. */
export function isBuild(path: string, cleanIgnored: readonly string[]): boolean {
  return wordsOf(cleanIgnored).some(name => `/${path}/`.includes(`/${name}/`))
}

/** What the rows of `git status --porcelain --ignored` permit. */
export interface TreeState {
  /** The paths of the build output. */
  build: string[]
  /** Why the worktree must stay, or an empty text. */
  fault: string
}

/** Reads the status of a worktree up to the first row that is a fault. */
export function readStatus(
  status: string,
  cleanIgnored: readonly string[],
): TreeState {
  const build: string[] = []

  for (const row of status.split('\n').filter(Boolean)) {
    if (!row.startsWith('!! ')) {
      return { build, fault: 'files are not committed' }
    }

    const shown = row.slice(3)
    const path = shown.replace(/\/$/, '')

    if (!isBuild(path, cleanIgnored)) {
      return { build, fault: `git ignores ${shown}, and it is not build output` }
    }

    build.push(path)
  }

  return { build, fault: '' }
}

/** Stops when the folder holds unknown work. Returns the build output. */
async function checkTree({ config, repo, slug, folder, tree }: Place): Promise<string[]> {
  if (!existsSync(`${tree}/.git`)) {
    keep(slug, `${folder} holds no worktree of ${repo.name}`)
  }

  const extra = readdirSync(folder).filter(name => name !== repo.name)

  if (extra.length > 0) {
    keep(slug, `${folder} also holds: ${eachWith(sortUnique(extra), ' ')}`)
  }

  if (await gitText(tree, 'symbolic-ref', '-q', '--short', 'HEAD') !== slug) {
    keep(slug, 'the worktree is not on the branch')
  }

  const status = await git(['-C', tree, 'status', '--porcelain', '--ignored'])

  if (status.code !== 0) {
    keep(slug, 'git status failed')
  }

  const { build, fault } = readStatus(chomp(status.stdout), config.clean_ignored)

  if (fault !== '') {
    keep(slug, fault)
  }

  return build
}

/**
 * Moves the worktree to the trash. The build output is large, and
 * `worktree.ts trash` removes it first, so it gets a folder of its own.
 */
function trashWorktree(place: Place, trash: string, build: readonly string[]): void {
  makeFolders(`${trash}/build`)

  if (!movePath(place.folder, `${trash}/worktree`)) {
    keep(place.slug, 'the move failed')
  }

  for (const [index, path] of build.entries()) {
    movePath(`${trash}/worktree/${place.repo.name}/${path}`, `${trash}/build/${index}`)
  }
}

/** Moves the worktree and the scratch folder of a package to the trash. */
function moveToTrash(place: Place, build: readonly string[]): void {
  const { config, slug, id } = place
  const seconds = Math.floor(Date.now() / 1000)
  const trash = `${config.worktrees}/.trash/${slug}-${id}-${seconds}`
  const scratch = `${config.scratch}/work/${slug}`

  if (isFolder(place.folder)) {
    trashWorktree(place, trash, build)
  }

  if (isFolder(scratch)) {
    makeFolders(trash)
    movePath(scratch, `${trash}/scratch`)
  }
}

/** Tells if a list of worktrees has the branch in one of them. */
export function hasBranch(list: string, branch: string): boolean {
  // A dot in the name matches each character, so it can only keep a branch.
  const row = new RegExp(`^branch ${branch}$`)
  return list.split('\n').some(line => row.test(line))
}

/** Removes the local branch when no other worktree has it. */
async function removeBranch(
  { repo, slug, branch }: Place,
  tip: string,
): Promise<number> {
  const list = await gitText(repo.clone, 'worktree', 'list', '--porcelain')

  if (hasBranch(list, branch)) {
    terminal.say(`the branch ${slug} stays: another worktree has it`)
    return 0
  }

  const code = await gitCode(repo.clone, 'update-ref', '-d', branch, tip)

  if (code === 0) {
    terminal.say(`removed the branch ${slug}`)
  }

  return code
}

/** Checks the names, and returns the places of a package. */
function placeOf(config: Config, { repo, slug, id }: Finished): Place {
  checkSlug(slug)
  checkSlug(id)
  const folder = `${config.worktrees}/${slug}`

  return {
    config,
    repo: useRepo(config, repo),
    slug,
    id,
    folder,
    tree: `${folder}/${repo}`,
    branch: `refs/heads/${slug}`,
  }
}

/** Does all checks before the first change, and then clears the package. */
async function clear(config: Config, finished: Finished): Promise<number> {
  const place = placeOf(config, finished)
  const { slug, branch, folder } = place
  const { clone } = place.repo
  const head = await gitText(
    clone,
    'rev-parse',
    '--verify',
    '-q',
    `${finished.head}^{commit}`,
  )

  if (head === '') {
    keep(slug, 'the head is not in the clone')
  }

  if (!await noAgentWorks(slug, 'drop')) {
    keep(slug, 'an agent works there, or the agents are not known')
  }

  const build = isFolder(folder) ? await checkTree(place) : []
  const tip = await gitText(clone, 'rev-parse', '--verify', '-q', branch)

  if (tip !== '' && !await isAncestor(clone, tip, head)) {
    keep(slug, 'the branch holds a commit that is not in the merged head')
  }

  if (await gitCode(clone, 'update-ref', `refs/keep/${slug}`, head) !== 0) {
    keep(slug, 'no ref was written')
  }

  moveToTrash(place, build)
  await gitCode(clone, 'worktree', 'prune')
  return tip === '' ? 0 : removeBranch(place, tip)
}

/**
 * Moves the folders of a finished package to the trash and removes its local
 * branch. A stop ends only this package. Returns the exit code.
 */
export function clearOne(config: Config, finished: Finished): Promise<number> {
  return inSubshell(() => clear(config, finished))
}
