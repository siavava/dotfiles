/** Temporary folders, and the files that a test finds in them. */
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

/** The text of each file, by its path below a folder. */
export type FileTexts = Record<string, string>

/** Makes a temporary folder. Give it to `removeFolder` after the tests. */
export function makeFolder(): string {
  return realpathSync(mkdtempSync(join(tmpdir(), 'skills-test-')))
}

export function removeFolder(folder: string): void {
  rmSync(folder, { recursive: true, force: true })
}

/** Writes a file and makes the folders above it. */
export function putFile(
  path: string,
  content: string | Uint8Array,
  mode?: number,
): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content, { mode })
}

/** Returns the text of a file, or a mark when nobody can read it. */
function textAt(path: string, encoding: 'utf8' | 'latin1'): string {
  try {
    return readFileSync(path, encoding)
  } catch {
    return '<not readable>'
  }
}

/** Returns the text of each file below a folder, sorted by its path. */
export function filesBelow(
  folder: string,
  encoding: 'utf8' | 'latin1' = 'utf8',
): FileTexts {
  const names = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => join(entry.parentPath, entry.name).slice(folder.length + 1))
    .sort()

  return Object.fromEntries(
    names.map(name => [name, textAt(join(folder, name), encoding)]),
  )
}

/**
 * Returns the files that a run wrote or changed, with their new text, and those
 * that it removed, with `null`.
 */
export function changedFiles(
  before: FileTexts,
  after: FileTexts,
): Record<string, string | null> {
  const names = Object.keys({ ...before, ...after })

  return Object.fromEntries(names
    .filter(name => before[name] !== after[name])
    .map(name => [name, after[name] ?? null]))
}
