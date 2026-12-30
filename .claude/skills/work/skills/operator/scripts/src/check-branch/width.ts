/** The check of the width of the added lines. */
import { wideLinesIn, type WideLine } from '@skills/common/diff'
import { sortUnique } from '@skills/common/text'

import type { Report } from './report.ts'

const PREFERRED = 100
const MOST = 130

/** The wide lines that a report shows. */
const SHOWN = 5

export async function checkWidth(report: Report, base: string): Promise<void> {
  const wide = await wideLinesIn('.', `${base}...HEAD`, PREFERRED)
  const tooWide = wide.filter(({ width }) => width > MOST)

  if (tooWide.length > 0) {
    report.fail(`${tooWide.length} added lines over ${MOST} columns:`)
    report.detail(firstLines(tooWide))
  } else if (wide.length > 0) {
    report.warn(`${wide.length} added lines over ${PREFERRED} columns:`)
    report.detail(firstLines(wide))
  } else {
    report.ok('width of added lines')
  }
}

function firstLines(wide: readonly WideLine[]): string[] {
  const lines = wide.map(({ width, file }) => `${width}\t${file}`)
  return sortUnique(lines).slice(0, SHOWN)
}
