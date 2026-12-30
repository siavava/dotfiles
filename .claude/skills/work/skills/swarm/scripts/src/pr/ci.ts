/** `pr.ts ci`: the state of the checks of each open pull request. */
import { checkState, countChecks, newestChecks } from '@skills/common/checks'
import { sideBySide, terminal, type Output } from '@skills/common/output'

import { useRepo, type Config, type RepoInUse } from '#config'

import {
  checkRuns,
  listForCi,
  neverStarted,
  type ListedPullRequest,
} from './github/index.ts'

/** Returns the names with a space before each one, or ` none`. */
function listed(names: readonly string[]): string {
  return names.length > 0 ? names.map(name => ` [${name}]`).join('') : ' none'
}

/** Prints one line for a pull request. */
async function ciOfPullRequest(
  repo: RepoInUse,
  pull: ListedPullRequest,
  output: Output,
): Promise<void> {
  const { headRefOid: head } = pull
  const id = `${repo.name}#${pull.number} ${pull.headRefName}`
  const checks = await checkRuns(repo.gh, head, output)

  if (checks === null) {
    output.say(`${id}: no answer from GitHub`)
    return
  }

  const { ok, pending } = countChecks(checks)
  const red = newestChecks(checks).filter(check => checkState(check) === 'red')
  const bad: string[] = []
  const dead: string[] = []

  for (const { id: job, name, conclusion } of red) {
    if (await neverStarted(repo.gh, job, 'drop')) {
      dead.push(name)
    } else {
      bad.push(`${name}: ${conclusion}`)
    }
  }

  output.say(
    `${id} ${head.slice(0, 8)} ${pull.mergeable} ok=${ok} run=${pending}`
      + ` failed:${listed(bad)} not-started:${listed(dead)}`,
  )
}

/** Prints the pull requests of a repository. Returns 1 for no answer. */
async function ciOfRepo(repo: RepoInUse, output: Output): Promise<number> {
  const pulls = await listForCi(repo.gh, output)

  for (const pull of pulls ?? []) {
    await ciOfPullRequest(repo, pull, output)
  }

  return pulls === null ? 1 : 0
}

/**
 * Prints the checks of each open pull request in the repositories, or in all of
 * them when the list is empty. Returns 1 when GitHub gave no answer for one.
 */
export async function ci(
  config: Config,
  names: readonly string[],
): Promise<number> {
  const asked = names.length > 0 ? names : Object.keys(config.repos)
  // A wrong name stops the command before the first call.
  const repos = asked.map(name => useRepo(config, name))
  const { code, text } = await sideBySide(repos, ciOfRepo)

  terminal.write(text)
  return code
}
