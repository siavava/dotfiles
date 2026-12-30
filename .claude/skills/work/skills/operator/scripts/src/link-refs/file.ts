/** The change of one markdown file. */
import { readFileSync, writeFileSync } from 'node:fs'

import { errorName, errorNumber, reasonOf } from '@skills/common/files'
import { Stop, terminal } from '@skills/common/output'

import { linkReferences } from './links.ts'

/** Writes the links into a file, and prints their number if there are any. */
export function linkFile(file: string, root: string): void {
  const { text, count } = linkReferences(readBytes(file), file, root)

  if (count === 0) {
    return
  }

  try {
    writeFileSync(file, text, 'latin1')
  } catch (error) {
    throw fileFault(file, error)
  }

  terminal.say(`${file}: ${count}`)
}

/** Reads a file with one character for each byte. A folder has no text. */
function readBytes(file: string): string {
  try {
    return readFileSync(file, 'latin1')
  } catch (error) {
    if (errorName(error) === 'EISDIR') {
      return ''
    }

    throw fileFault(file, error)
  }
}

function fileFault(file: string, error: unknown): Stop {
  return new Stop(errorNumber(error), `${file}: ${reasonOf(error)}`, 'stderr')
}
