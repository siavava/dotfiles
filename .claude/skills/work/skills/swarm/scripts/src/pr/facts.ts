/** `pr.ts facts`: what the operator reads before a merge. */
import { existsSync } from 'node:fs'

import { Stop, type Output } from '@skills/common/output'
import { fetchOrigin } from '@skills/common/process'
import { chomp } from '@skills/common/text'

import { askAgents } from '#agents'
import { useRepo, type Config } from '#config'
import { checkSlug } from '#slug'

import { reportBody, reportHead, reportMessage } from './body/index.ts'
import {
  hasCommit,
  reportBase,
  reportBranch,
  reportStack,
  type Branch,
  type Shared,
} from './branch/index.ts'
import { reportChecks } from './checks.ts'
import { viewPullRequest } from './github/index.ts'
import { Report } from './report/index.ts'

/** The pull request that `facts` looks at. */
export interface Asked {
  /** The name of the repository in the configuration. */
  repo: string
  number: string
  slug: string
  /** Accept a check that GitHub did not start when a comment proves it. */
  localProof: boolean
}

/** Nothing is shared when one pull request is asked alone. */
export const NOTHING_SHARED: Shared = { fetched: false, heads: null }

/**
 * Prints the facts of one pull request. Returns 0, 1 for a fault, or 3 when
 * only texts for a person are left.
 */
export async function facts(
  config: Config,
  asked: Asked,
  output: Output,
  shared: Shared = NOTHING_SHARED,
): Promise<number> {
  checkSlug(asked.slug)

  const { number, slug } = asked
  const repo = useRepo(config, asked.repo)
  const report = new Report(output)
  const pull = await viewPullRequest(repo.gh, number, output)

  if (pull === null) {
    throw new Stop(2)
  }

  reportHead(report, config, repo, pull, number, slug)
  await reportChecks(report, repo, pull, number, asked.localProof)
  reportBody(report, config, repo, pull, number)
  reportMessage(report, config, repo, pull.title, number)

  const branch: Branch = {
    report,
    repo,
    number,
    slug,
    tree: `${config.worktrees}/${slug}/${repo.name}`,
    base: `origin/${repo.base}`,
    head: pull.headRefOid,
  }

  if (await canReadBranch(branch, shared)) {
    await reportStack(branch, shared)
    await reportBranch(branch, config)
    await reportBase(branch, config.scratch)
    await reportAgents(report, slug)
  }

  return report.code()
}

/** Tells if the worktree holds the head, after a fetch when it is necessary. */
async function canReadBranch(branch: Branch, shared: Shared): Promise<boolean> {
  const { report, tree, head } = branch
  const { output } = report

  if (!existsSync(`${tree}/.git`)) {
    report.fault(`no worktree at ${tree}, so the branch was not read`)
    return false
  }

  if (!shared.fetched && !await fetchOrigin(tree, { stdout: output, stderr: output })) {
    report.fault('git fetch failed, so the facts below can be old')
  }

  if (!await hasCommit(branch, head)) {
    report.fault('the head is not in the worktree')
    return false
  }

  return true
}

/** Prints the agents that work on the branch, or a fault for no sure answer. */
async function reportAgents(report: Report, slug: string): Promise<void> {
  const { kind, stdout, stderr } = await askAgents(slug, 'keep')
  const text = chomp(stdout + stderr)

  if (kind === 'yes') {
    report.say(`agents at work here: ${text}`)
  } else if (kind !== 'no') {
    report.fault(`the agents are not known: ${text.split('\n').at(-1)}`)
  }
}
