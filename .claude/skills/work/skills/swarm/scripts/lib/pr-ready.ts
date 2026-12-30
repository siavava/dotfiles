/** `pr.ts ready`: the facts of each pull request that `watch` printed. */
import { useRepo, type Config } from './config.ts'
import { freeText } from './disk.ts'
import { fetchOrigin } from './git.ts'
import { terminal, type Output } from './output.ts'
import { sideBySide } from './parallel.ts'
import { facts, NOTHING_SHARED, type Asked } from './pr-facts.ts'
import { openHeads } from './pr-github.ts'
import type { Shared } from './pr-tree.ts'
import { linesOf, sortedSet } from './text.ts'

/** Returns the pull requests in the output of `watch`, in its order. */
export function rowsOf(text: string): Asked[] {
  return linesOf(text)
    .filter(line => /^[A-Za-z0-9._-]+#[0-9]+ /.test(line))
    .map(line => {
      const [id = '', slug = ''] = line.split(/[ \t]+/)
      const [repo = '', number = ''] = id.split('#')
      return { repo, number, slug, localProof: false }
    })
}

/** Prints the facts of each pull request in a text, then the free space. */
export async function ready(config: Config, text: string): Promise<number> {
  const rows = rowsOf(text)
  const shared = await shareRepos(config, sortedSet(rows.map(row => row.repo)))

  const { text: printed } = await sideBySide(
    rows,
    async (row, output) => {
      await facts(config, row, output, shared.get(row.repo))
    },
    'merged',
  )
  terminal.write(printed)

  terminal.say(`free: ${freeText(config.disk_path)} GiB`)
  return 0
}

/**
 * Reads what the pull requests of a repository share. The worktrees of a
 * repository share the refs of its clone, so one fetch is enough for all of
 * them. After a failure here, `facts` asks again itself.
 */
async function shareRepos(
  config: Config,
  names: readonly string[],
): Promise<Map<string, Shared>> {
  const shared = new Map(names.map(name => [name, { ...NOTHING_SHARED }]))

  await sideBySide(names, async (name, output) => {
    await shareRepo(config, name, shared.get(name)!, output)
  })

  return shared
}

async function shareRepo(
  config: Config,
  name: string,
  shared: Shared,
  output: Output,
): Promise<void> {
  const repo = useRepo(config, name)

  shared.fetched = await fetchOrigin(
    repo.clone,
    { stdout: output, stderr: 'drop' },
  )
  shared.heads = await openHeads(repo.gh, 'drop')
}
