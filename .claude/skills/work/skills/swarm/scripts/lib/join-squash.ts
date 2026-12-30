/** `join.ts squash`: a stacked branch after the merge of the one below it. */
import { noAgentWorks } from './agents-answer.ts'
import { gitText, isAncestor } from './git.ts'
import {
  mergeCommit,
  requireClean,
  requireFetch,
  stop,
  take,
  type Join,
} from './join-merge.ts'
import { requireFolder } from './join-prove.ts'
import { terminal } from './output.ts'
import { git } from './run.ts'
import { Stop } from './stop.ts'
import { firstLine, tailLines } from './text.ts'

/** The lines of the diff that the script shows. */
const DIFF_LINES = 5

/**
 * Checks that the squash is the lower branch on the base before it. Returns
 * the commit before the squash.
 */
async function checkSquash(
  tree: string,
  lower: string,
  squash: string,
): Promise<string> {
  const before = await gitText(tree, 'rev-parse', '--verify', '-q', `${squash}^`)

  if (before === '') {
    stop(`no commit ${squash}`)
  }

  const want = await gitText(tree, 'rev-parse', `${squash}^{tree}`)
  const merged = await gitText(tree, 'merge-tree', '--write-tree', lower, before)

  if (firstLine(merged) !== want) {
    stop('the squash is not the lower branch plus the base')
  }

  return before
}

/** Prints the new commit and the files that the branch adds. */
async function showResult(tree: string, squash: string): Promise<number> {
  const commit = await gitText(tree, 'log', '-1', '--format=%h %G?')
  terminal.say(`joined at ${commit}`)
  const diff = await git(['-C', tree, 'diff', '--stat', squash, 'HEAD'])
  terminal.write(tailLines(diff.stdout, DIFF_LINES))
  return diff.code
}

/**
 * Joins a stacked branch to the base branch after the squash merge of the
 * branch below it. It moves HEAD, so it stops while an agent works there.
 */
export async function joinSquash(
  join: Join,
  lower: string,
  squash: string,
): Promise<number> {
  const { repo, slug, tree } = join

  if (!await noAgentWorks(slug, 'inherit')) {
    stop(`an agent works in ${slug}, or the agents are not known`)
  }

  requireFolder(tree)
  await requireClean(tree, 'files are not committed')
  await requireFetch(tree)
  const before = await checkSquash(tree, lower, squash)

  // The last merge keeps the tree of this branch, so the branch must first hold
  // the last head of the lower branch and all that came before the squash.
  await take(join, 'the last head of the lower branch', lower)
  await take(join, repo.base, before)

  if (!await isAncestor(tree, squash, 'HEAD')) {
    const subject = 'join the squash of the lower branch'

    if (await mergeCommit(join, subject, squash, ['-s', 'ours']) !== 0) {
      throw new Stop(1)
    }
  }

  return showResult(tree, squash)
}
