/** Questions about files, and the text of a file. */
import { readFileSync, statSync } from 'node:fs'

/**
 * Tells if a path is a folder or a link to one. It throws for a path that this
 * user cannot read: no answer must not look like "no folder".
 */
export function isFolder(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false
}

/**
 * Reads a text file in UTF-8 and changes each line end to a line feed. It
 * keeps a byte order mark, and throws a `TypeError` for bytes that are not
 * UTF-8.
 */
export function readText(path: string): string {
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
    .decode(readFileSync(path))
    .replace(/\r\n?/g, '\n')
}

/** Tells if a file exists and is not empty. */
export function hasText(path: string): boolean {
  try {
    const stats = statSync(path)
    return stats.isFile() && stats.size > 0
  } catch {
    return false
  }
}

/** Returns the text of a file, or an empty text when it does not exist. */
export function textOfFile(path: string): string {
  return hasText(path) ? readFileSync(path, 'utf8') : ''
}
