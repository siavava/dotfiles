/** The added lines of a branch that are too wide. */
import { gitInTime, type RunOptions } from '../process/index.ts'
import { lengthOf } from '../text/index.ts'
import { unquoteName } from './names.ts'

/** Files that tools write: whole names, the ends of names, and a folder. */
const GENERATED_NAMES = ['lock.json']
const GENERATED_ENDS = ['.lock', '-lock.json', '.cloc', '.svg', '.snap']
const GENERATED_FOLDER = '__snapshots__'

/** The start of a hunk: the numbers of removed and of added lines. */
const HUNK = /^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/

/** The options that make a diff which `wideLines` can read on each machine. */
const DIFF = [
  '-c',
  'core.quotePath=false',
  'diff',
  '--unified=0',
  '--no-color',
  '--no-ext-diff',
  '--src-prefix=a/',
  '--dst-prefix=b/',
]

/** An added line that is over the limit. */
export interface WideLine {
  /** The number of Unicode characters. */
  width: number
  file: string
}

/** Tells if a tool writes the file, so that its width has no meaning. */
export function isGenerated(file: string): boolean {
  const parts = file.split('/')
  const name = parts.pop() ?? ''

  return parts.includes(GENERATED_FOLDER)
    || GENERATED_NAMES.includes(name)
    || GENERATED_ENDS.some(end => name.endsWith(end))
}

/** Changes a text with one character for each byte to normal text. */
function decoded(bytes: string): string {
  return Buffer.from(bytes, 'latin1').toString()
}

/** Returns the file of a "+++ b/…" line. Git puts a tab after a name with a space. */
function fileOf(line: string): string {
  const name = line.slice('+++ '.length).replace(/\t$/, '')
  return unquoteName(name).replace(/^b\//, '')
}

/**
 * Finds the added lines over a limit in a diff with the prefixes "a/" and "b/".
 * Each character of `diff` is one byte. The counts of a hunk tell its lines
 * from a file header, so an added line can start with "++".
 */
export function wideLines(diff: string, limit: number): WideLine[] {
  const wide: WideLine[] = []
  let file = ''
  let removed = 0
  let added = 0

  for (const line of diff.split('\n')) {
    if (removed > 0 && line.startsWith('-')) {
      removed--
    } else if (added > 0 && line.startsWith('+')) {
      added--
      const width = lengthOf(decoded(line.slice(1)))

      if (width > limit && !isGenerated(file)) {
        wide.push({ width, file: decoded(file) })
      }
    } else if (line.startsWith('+++ ')) {
      file = fileOf(line)
    } else {
      const counts = HUNK.exec(line)
      removed = counts ? Number(counts[1] ?? 1) : removed
      added = counts ? Number(counts[2] ?? 1) : added
    }
  }

  return wide
}

/** Finds the added lines over a limit in a range of commits, such as `a...b`. */
export async function wideLinesIn(
  folder: string,
  range: string,
  limit: number,
  options: RunOptions = {},
): Promise<WideLine[]> {
  const { stdout } = await gitInTime(
    ['-C', folder, ...DIFF, range],
    { ...options, encoding: 'latin1' },
  )

  return wideLines(stdout, limit)
}
