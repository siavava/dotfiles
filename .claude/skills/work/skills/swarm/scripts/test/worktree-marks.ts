/** Marks for what is not equal in two runs of the worktree, join, land and pr tests. */
import { spawnSync } from 'node:child_process'

import { SCRIPTS } from './helpers.ts'
import { asLines } from './json-expected.ts'

/** A full hash, or a short one as git and the scripts print it. */
const HASH = /(?<![0-9a-z])[0-9a-f]{7,40}(?![0-9a-z])/g

/**
 * Replaces the temporary folder, the clock times, the free space and the hashes
 * of commits. A fresh key signs the commits, so their hashes change. The hash
 * of a tree does not change and gets no mark.
 *
 * `<sha-2>` is the second commit that this object read, so two places with the
 * same mark hold the same commit. `<sha-2:8>` is its first 8 characters.
 */
export class Marks {
  private readonly order: string[] = []
  private commits: string[] = []

  constructor(
    private readonly root: string,
    private readonly repositories: readonly string[],
  ) {}

  /** Reads which hashes are commits. Call it after each change. */
  refresh(): void {
    this.commits = this.repositories.flatMap(folder => {
      const { stdout } = spawnSync(
        'git',
        ['-C', folder, 'cat-file', '--batch-all-objects', '--batch-check'],
        { encoding: 'utf8' },
      )

      return stdout
        .split('\n')
        .filter(line => line.split(' ')[1] === 'commit')
        .map(line => line.slice(0, 40))
    })
  }

  /** Returns a text with marks. A commit gets its number the first time. */
  apply(text: string): string {
    return text
      .replaceAll(this.root, '<root>')
      .replaceAll(SCRIPTS, '<scripts>')
      .replace(HASH, hash => this.nameOf(hash))
      .replace(/^- \d{4}-\d\d-\d\d \d\d:\d\d /gm, '- <time> ')
      // The name of a folder in the trash ends with a time in seconds.
      .replace(/(?<=\.trash\/[^/\n]*-)\d{10}(?!\d)/g, '<time>')
      .replace(/^((?:trash: .*, )?free: )\d+ GiB/gm, '$1<n> GiB')
      .replace(/(?<=STOP: )\d+ GiB(?= free)/g, '<n> GiB')
  }

  private nameOf(hash: string): string {
    const commit = this.commits.find(item => item.startsWith(hash))

    if (commit === undefined) {
      return hash
    }

    if (!this.order.includes(commit)) {
      this.order.push(commit)
    }

    const number = this.order.indexOf(commit) + 1
    return hash.length === 40 ? `<sha-${number}>` : `<sha-${number}:${hash.length}>`
  }
}

/** The text of each file, folder and question to git, by its name. */
export type Entries = Record<string, string>

/**
 * Returns the entries that a run added or changed as lines, and `null` for each
 * entry that it removed. A removed folder stands for all that was below it.
 */
export function changedEntries(
  before: Entries,
  after: Entries,
  marks: Marks,
): Record<string, string[] | null> {
  const gone = Object.keys(before).filter(name => !(name in after))
  const folders = gone.filter(name => name.endsWith('/'))
  const removed = gone.filter(name =>
    !folders.some(folder => folder !== name && name.startsWith(folder)))
  const written = Object.entries(after).filter(([name, text]) => before[name] !== text)

  return Object.fromEntries([
    ...removed.map(name => [marks.apply(name), null]),
    ...written.map(([name, text]) => [marks.apply(name), asLines(marks.apply(text))]),
  ])
}
