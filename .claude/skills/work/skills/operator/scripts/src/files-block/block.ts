/** The Files block of a pull request. */
import { unquoteName } from '@skills/common/diff'

/** A copied file is new. A file with another type is a changed file. */
const SECTIONS = [
  { label: 'New', letters: 'AC' },
  { label: 'Changed', letters: 'MT' },
  { label: 'Renamed', letters: 'R' },
  { label: 'Deleted', letters: 'D' },
]

/** Makes the Files block of a pull request from `--name-status` output. */
export function filesBlock(status: string): string {
  const lines = status.replaceAll('\0', '').split('\n')
  const sections = SECTIONS
    .map(({ label, letters }) => section(lines, label, letters))
    .join('')

  return `<details><summary>Files</summary>\n\n${sections}</details>\n`
}

/** A renamed or copied file has two names. The last one is the new name. */
function section(lines: string[], label: string, letters: string): string {
  const rows = lines
    .filter(line => line !== '' && letters.includes(line.charAt(0)))
    .map(line => `- \`${shownName(line.split('\t').at(-1) ?? '')}\``)

  return rows.length === 0 ? '' : `${label}:\n\n${rows.join('\n')}\n\n`
}

/** A name with a control character keeps its quotes, to stay on one line. */
function shownName(name: string): string {
  const plain = unquoteName(name)

  return /[\0-\x1f\x7f]/.test(plain) ? name : plain
}
