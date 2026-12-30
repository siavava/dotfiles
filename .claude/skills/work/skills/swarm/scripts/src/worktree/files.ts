/** Folders that `worktree.ts` makes, moves and removes. */
import {
  cpSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmdirSync,
  rmSync,
  unlinkSync,
} from 'node:fs'

import { isFolder, reasonOf } from '@skills/common/files'
import { terminal, type Output } from '@skills/common/output'

/** Returns the first part of a path that is not a folder. */
function firstFault(path: string): string {
  const parts = path.split('/')
  const places = parts.map((_, index) => parts.slice(0, index + 1).join('/'))
  return places.slice(1).find(place => !isFolder(place)) ?? path
}

/** Makes a folder and those above it. After an error it prints the reason. */
export function makeFolders(path: string, output: Output = terminal): boolean {
  try {
    mkdirSync(path, { recursive: true })
    return true
  } catch (error) {
    output.warn(`mkdir: ${firstFault(path)}: ${reasonOf(error)}`)
    return false
  }
}

/** Copies a path to another disk, and removes the source after a full copy. */
function moveByCopy(from: string, to: string): void {
  cpSync(from, to, {
    recursive: true,
    preserveTimestamps: true,
    verbatimSymlinks: true,
  })
  rmSync(from, { recursive: true, force: true })
}

/**
 * Moves a file, a link or a folder to a path that does not exist. After an
 * error it prints the reason and returns false. `rename` is a parameter for the
 * tests only.
 */
export function movePath(
  from: string,
  to: string,
  output: Output = terminal,
  rename: (from: string, to: string) => void = renameSync,
): boolean {
  try {
    try {
      rename(from, to)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EXDEV') {
        throw error
      }

      moveByCopy(from, to)
    }

    return true
  } catch (error) {
    output.warn(`mv: rename ${from} to ${to}: ${reasonOf(error)}`)
    return false
  }
}

/** Removes what it can below a path, and prints each path that stays. */
function removeEach(path: string, output: Output): void {
  try {
    if (!lstatSync(path).isDirectory()) {
      unlinkSync(path)
      return
    }

    for (const name of readdirSync(path)) {
      removeEach(`${path}/${name}`, output)
    }

    rmdirSync(path)
  } catch (error) {
    output.warn(`rm: ${path}: ${reasonOf(error)}`)
  }
}

/**
 * Removes a path as `rm -rf` does: it never follows a link, and a file that it
 * cannot remove does not stop it. A path that does not exist is no error.
 */
export function removeTree(path: string, output: Output = terminal): void {
  try {
    rmSync(path, { recursive: true, force: true })
  } catch {
    removeEach(path, output)
  }
}
