/** The free disk space. */
import { statfsSync } from 'node:fs'

import { terminal, type Output } from '../output/index.ts'

const GIB = 2 ** 30

/**
 * Returns the free space in GiB, with its fraction. It counts the blocks that a
 * normal user can take. For a path that does not exist it prints
 * an error and returns NaN. No comparison with NaN is true, so a caller with a
 * floor must check for NaN first.
 */
export function freeGib(path: string, output: Output = terminal): number {
  try {
    const { bavail, bsize } = statfsSync(path)
    return (bavail * bsize) / GIB
  } catch {
    output.warn(`df: ${path}: No such file or directory`)
    return Number.NaN
  }
}

/** Returns a free space as a script prints it: full GiB, never too many. */
export function fullGib(free: number): string {
  return Number.isNaN(free) ? '' : String(Math.floor(free))
}

/** Returns a free space with one decimal, for a comparison with a floor. */
export function shortGib(free: number): string {
  return String(Math.floor(free * 10) / 10)
}

/** Returns the free space of a path in full GiB, as text. No answer is an empty text. */
export function freeText(path: string): string {
  return fullGib(freeGib(path))
}
