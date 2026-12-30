/** The worktree of a pull request, and git questions about it. */
import { git, type RunResult } from '@skills/common/process'
import { chomp, linesOf } from '@skills/common/text'

import type { RepoInUse } from '#config'

import type { OpenHead } from '../github/index.ts'
import type { Report } from '../report/index.ts'

/** The branch that `facts` reads in its worktree. */
export interface Branch {
  report: Report
  repo: RepoInUse
  number: string
  slug: string
  /** The folder of the worktree. */
  tree: string
  /** `origin/` and the base branch. */
  base: string
  /** The full hash of the head that GitHub gives. */
  head: string
}

/** Runs git in the worktree. Its error text goes to the output of the facts. */
export function gitHere(
  branch: Branch,
  args: readonly string[],
): Promise<RunResult> {
  return git(['-C', branch.tree, ...args], { stderr: branch.report.output })
}

/** Returns the text that git prints there, without the line ends at its end. */
export async function textHere(
  branch: Branch,
  ...args: string[]
): Promise<string> {
  return chomp((await gitHere(branch, args)).stdout)
}

/** Returns the lines that git prints there. */
export async function linesHere(
  branch: Branch,
  ...args: string[]
): Promise<string[]> {
  return linesOf((await gitHere(branch, args)).stdout)
}

/** Tells if the worktree has a commit. */
export async function hasCommit(branch: Branch, hash: string): Promise<boolean> {
  const { code } = await git(
    ['-C', branch.tree, 'cat-file', '-e', hash],
    { stderr: 'drop' },
  )

  return code === 0
}

/** What the pull requests of one repository share in `ready`. */
export interface Shared {
  /** The clone, and so each worktree, has the new refs. */
  fetched: boolean
  /** The open pull requests, or null when GitHub gave no answer. */
  heads: OpenHead[] | null
}
