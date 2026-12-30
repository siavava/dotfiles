/** The links in place of backticked markdown file names. */
import { statSync } from 'node:fs'
import { dirname } from 'node:path'

import { joinPath, relativePath } from '#paths'

const FENCE = /^[ \t-\r]*(```|~~~)/

/**
 * The first part of the pattern is false for the text of a link. The last part
 * is false for a reference that already has a link target.
 */
const REFERENCE =
  /(?<!\[)`((?:design\/)?[A-Za-z0-9][A-Za-z0-9./-]*\.md)`(?!\]\()/g

const DESIGN = 'design/'

export interface Linked {
  text: string
  /** The number of references that became links. */
  count: number
}

/**
 * Turns each reference to a file that exists into a link. Each character of
 * `text` is one byte, so a file that is not UTF-8 stays correct.
 */
export function linkReferences(
  text: string,
  file: string,
  root: string,
): Linked {
  let count = 0
  let fenced = false

  const lines = text.split('\n').map(line => {
    if (FENCE.test(line)) {
      fenced = !fenced

      return line
    }

    if (fenced) {
      return line
    }

    return line.replace(REFERENCE, (whole, reference: string) => {
      const target = targetOf(reference, file, root)

      if (target === undefined) {
        return whole
      }

      count += 1

      return `[${whole}](${target})`
    })
  })

  return { text: lines.join('\n'), count }
}

/**
 * The path from the file to the reference, as bytes, or nothing if there is no
 * such file. The folder of the file is the start of a reference. The root is
 * the start of a reference that begins with "design/".
 */
function targetOf(
  reference: string,
  file: string,
  root: string,
): string | undefined {
  const folder = dirname(file)
  const path = reference.startsWith(DESIGN)
    ? joinPath(root, reference.slice(DESIGN.length))
    : joinPath(folder, reference)

  if (!isFile(path)) {
    return undefined
  }

  return Buffer.from(relativePath(path, folder)).toString('latin1')
}

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}
