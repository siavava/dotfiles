/** The checks of the title, the head and the body of a pull request. */
import { ghObject, orNull } from '@skills/common/process'
import { chomp, lengthOf, sortUnique } from '@skills/common/text'

import type { Report } from './report.ts'

const TITLE_MOST = 60

/** Words that tell how the work went, in place of what the change does. */
const TOLD = new RegExp(
  'the owner asked|the user wanted|a follow-up from|per the brief'
    + '|the brief|approved|turned it down|generated with|co-authored-by',
  'gi',
)

const PARTS = [
  '## Why',
  '## What',
  '## Verification',
  '<summary>Files</summary>',
]

interface PullRequest {
  title: string
  head: string
  body: string
}

export async function checkPullRequest(
  report: Report,
  number: string,
  repo: string,
): Promise<void> {
  const pr = await readPullRequest(number, repo)

  if (pr === null) {
    report.fail(`cannot read PR ${number}`)

    return
  }

  checkTitle(report, pr.title)
  checkHead(report, pr.head)
  checkBody(report, pr.body)
}

async function readPullRequest(
  number: string,
  repo: string,
): Promise<PullRequest | null> {
  const place = repo === '' ? [] : ['--repo', repo]
  const values = await orNull(ghObject(
    ['pr', 'view', number, ...place, '--json', 'title,headRefName,body'],
    { stderr: 'drop' },
  ))

  if (values === null) {
    return null
  }

  return {
    title: chomp(String(values.title ?? null)),
    head: chomp(String(values.headRefName ?? null)),
    body: chomp(String(values.body ?? null)),
  }
}

function checkTitle(report: Report, title: string): void {
  const length = lengthOf(title)

  if (length > TITLE_MOST) {
    report.fail(`PR title has ${length} characters (${TITLE_MOST} at most)`)
  } else {
    report.ok(`PR title, ${length} characters`)
  }
}

function checkHead(report: Report, head: string): void {
  if (head.startsWith('claude/')) {
    report.fail(`PR head '${head}' has the claude/ prefix`)
  } else {
    report.ok(`PR head ${head}`)
  }
}

function checkBody(report: Report, body: string): void {
  const told = narration(body)

  if (told.length > 0) {
    report.fail(`PR body has: ${told.join(',')}`)
  } else {
    report.ok('PR body wording')
  }

  for (const part of PARTS.filter(text => !body.includes(text))) {
    report.fail(`PR body lacks ${part}`)
  }
}

/** The phrases of a body that a pull request must not have. */
function narration(body: string): string[] {
  return sortUnique(body.match(TOLD) ?? [])
}
