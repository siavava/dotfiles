/** The packages and the open branches that a pull request stands on. */
import { run } from '@skills/common/process'
import { chomp, eachWith } from '@skills/common/text'

import { sibling } from '#sibling'

import { openHeads, type OpenHead } from '../github/index.ts'
import {
  gitHere,
  hasCommit,
  textHere,
  type Branch,
  type Shared,
} from './tree.ts'

/** Prints a fault for each package or branch that must merge first. */
export async function reportStack(branch: Branch, shared: Shared): Promise<void> {
  const { report, repo, number } = branch
  await reportWaitingPackages(branch)

  const open = shared.heads ?? await openHeads(repo.gh, report.output)

  if (open === null) {
    report.fault('the open pull requests are not known')
    return
  }

  for (const other of open) {
    if (String(other.number) !== number && await holdsCommitsOf(branch, other)) {
      report.fault(`the branch holds commits of the open ${repo.name}#${other.number}`)
    }
  }
}

async function reportWaitingPackages(branch: Branch): Promise<void> {
  const { report, repo, slug } = branch
  const { code, stdout } = await run(
    [...sibling('plan'), 'waits', repo.name, slug],
    { stderr: report.output },
  )
  const waits = chomp(stdout)

  if (code !== 0) {
    report.fault('the waits of the package are not known')
  }

  if (waits !== '') {
    report.fault(`the package waits for: ${eachWith(waits.split('\n'), ' ')}`)
  }
}

/** A merge must not bring in a package that did not merge itself. */
async function holdsCommitsOf(branch: Branch, other: OpenHead): Promise<boolean> {
  const { base, head } = branch
  const sha = other.headRefOid

  if (!await hasCommit(branch, sha)) {
    return false
  }

  const above = await gitHere(branch, ['merge-base', '--is-ancestor', head, sha])

  // The branch above this one holds this head, and that is correct.
  if (above.code === 0) {
    return false
  }

  const all = await textHere(branch, 'rev-list', '--count', `${base}..${sha}`)
  const own = await textHere(branch, 'rev-list', '--count', `${base}..${sha}`, `^${head}`)
  return all !== own
}
