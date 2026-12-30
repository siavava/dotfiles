/** A branch behind its base can merge as text and still be wrong. */
import { readdirSync, readFileSync } from 'node:fs'

import { linesHere, textHere, type Branch } from './pr-tree.ts'
import { git } from './run.ts'
import { eachWith, linesOf, sortedSet } from './text.ts'

/** Returns the folder of a path, and `.` for a file at the top. */
export function folderOf(path: string): string {
  const end = path.lastIndexOf('/')
  return end === -1 ? '.' : path.slice(0, end)
}

/** Returns the folders that are in the two lists of paths, sorted. */
export function sharedFolders(
  ours: readonly string[],
  theirs: readonly string[],
): string[] {
  const other = new Set(theirs.map(folderOf))
  return sortedSet(ours.map(folderOf)).filter(folder => other.has(folder))
}

/** Prints what the base branch has more, and what a joined proof covers. */
export async function reportBase(branch: Branch, scratch: string): Promise<void> {
  const { base, head } = branch
  const behind = await textHere(branch, 'rev-list', '--count', `${head}..${base}`)

  if (Number(behind) > 0) {
    await reportBehind(branch, behind)
  }

  for (const name of proofNames(scratch, branch.repo.name)) {
    await reportProof(branch, scratch, name)
  }
}

async function reportBehind(branch: Branch, behind: string): Promise<void> {
  const { report, tree, base, head } = branch
  const ours = await linesHere(branch, 'diff', '--name-only', `${base}...${head}`)
  const theirs = await linesHere(branch, 'diff', '--name-only', `${head}...${base}`)
  const both = sharedFolders(ours, theirs)
  report.say(
    `behind by ${behind}. Folders changed on both sides: `
      + eachWith(both.length > 0 ? both : ['none'], ' '),
  )

  const { code } = await git(
    ['-C', tree, 'merge-tree', '--write-tree', head, base],
    { stdout: 'drop', stderr: 'drop' },
  )

  if (code !== 0) {
    report.fault(`conflicts with ${base}`)
  }
}

/** Returns the names of the proof files of a repository, sorted. */
function proofNames(scratch: string, repo: string): string[] {
  try {
    return sortedSet(readdirSync(scratch).filter(
      name => name.startsWith(`${repo}-join-`) && name.endsWith('.proof'),
    ))
  } catch {
    return []
  }
}

function proofLines(path: string): string[] {
  try {
    return linesOf(readFileSync(path, 'utf8'))
  } catch {
    return []
  }
}

/** Compares a proof of `join.ts prove` with the branch and its base. */
async function reportProof(
  branch: Branch,
  scratch: string,
  name: string,
): Promise<void> {
  const { report, slug, base, head } = branch
  const lines = proofLines(`${scratch}/${name}`)

  // A dot in the slug matches each character.
  if (!lines.some(line => new RegExp(`^branch ${slug} `).test(line))) {
    return
  }

  if (!lines.some(line => new RegExp(`^branch ${slug} ${head}$`).test(line))) {
    report.fault(`${name} proves another head of this branch`)
  }

  if (!lines.includes(`base ${await textHere(branch, 'rev-parse', base)}`)) {
    report.say(`note: the base branch moved after ${name}`)
  }
}
