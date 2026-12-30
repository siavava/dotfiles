/** The free disk space. */
import { statfsSync } from 'node:fs'

import { terminal, type Output } from './output.ts'

const GIB = 2 ** 30

/**
 * Returns the free space in full GiB, without the fraction. It counts the
 * blocks that a normal user can take. For a path that does not exist it prints
 * an error and returns NaN. No comparison with NaN is true, so a caller with a
 * floor must check for NaN first.
 */
export function freeGib(path: string, output: Output = terminal): number {
  try {
    const { bavail, bsize } = statfsSync(path)
    return Math.floor((bavail * bsize) / GIB)
  } catch {
    output.warn(`df: ${path}: No such file or directory`)
    return Number.NaN
  }
}

/** Returns the free space as a script prints it. No answer is an empty text. */
export function freeText(path: string): string {
  const free = freeGib(path)
  return Number.isNaN(free) ? '' : String(free)
}
