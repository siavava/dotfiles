/** The checks of the name, the base and the commits of a branch. */
import { gitText, isAncestor } from '@skills/common/process'
import { linesOf } from '@skills/common/text'

import type { Report } from './report.ts'

const BOT = 'evilalt'
const SUBJECT = /^[0-9a-f]+ \([a-z]+\): [^A-Z]/u

export async function checkBranchName(report: Report): Promise<void> {
  const branch = await gitText('.', 'rev-parse', '--abbrev-ref', 'HEAD')

  if (branch.startsWith('claude/')) {
    report.fail(`branch '${branch}' has the claude/ prefix`)
  } else {
    report.ok(`branch ${branch}`)
  }
}

/** Checks the base and the number of commits, and returns that number. */
export async function checkBase(report: Report, base: string): Promise<string> {
  if (await isAncestor('.', base, 'HEAD')) {
    report.ok(`${base} is an ancestor`)
  } else {
    report.fail(`${base} is not an ancestor of HEAD`)
  }

  const count = await gitText('.', 'rev-list', '--count', `${base}..HEAD`)

  if (count === '0') {
    report.fail(`no commits over ${base}`)
  }

  return count
}

/** The commits that break the signature rule, one log line for each. */
export interface SignatureFaults {
  unsigned: string[]
  signedBot: string[]
}

/** Reads log lines "<hash> <signature> <author> <subject>". */
export function signatureFaults(lines: string[]): SignatureFaults {
  const commits = lines.map(line => {
    const [, signature, author] = line.trim().split(/[ \t]+/)

    return { line, signed: signature === 'G', bot: author === BOT }
  })

  return {
    unsigned: commits
      .filter(({ signed, bot }) => !signed && !bot)
      .map(({ line }) => line),
    signedBot: commits
      .filter(({ signed, bot }) => signed && bot)
      .map(({ line }) => line),
  }
}

export async function checkSignatures(
  report: Report,
  base: string,
  count: string,
): Promise<void> {
  const lines = await log('%h %G? %an %s', base)
  const { unsigned, signedBot } = signatureFaults(lines)

  if (unsigned.length > 0) {
    report.fail('authored commits without a good signature:')
    report.detail(unsigned)
  } else if (signedBot.length > 0) {
    report.fail(`${BOT} commits that are signed:`)
    report.detail(signedBot)
  } else {
    report.ok(`${count} commits, authored ones signed`)
  }
}

/** Returns the lines "<hash> <subject>" that do not have the right form. */
export function badSubjects(lines: string[]): string[] {
  return lines.filter(line => !SUBJECT.test(line))
}

export async function checkSubjects(report: Report, base: string): Promise<void> {
  const bad = badSubjects(await log('%h %s', base))

  if (bad.length > 0) {
    report.fail("subjects not in the form '(type): lowercase clause':")
    report.detail(bad)
  } else {
    report.ok('commit subjects')
  }
}

/** Says what is wrong in the text of the commit messages, or nothing. */
export function messageFault(messages: string): string | undefined {
  if (/co-authored-by: claude|generated with/i.test(messages)) {
    return 'attribution in a commit message'
  }

  if (messages.includes('—')) {
    return 'em-dash in a commit message'
  }

  return undefined
}

export async function checkMessages(report: Report, base: string): Promise<void> {
  const messages = await log('%B', base)
  const fault = messageFault(messages.join('\n'))

  if (fault === undefined) {
    report.ok('commit messages')
  } else {
    report.fail(fault)
  }
}

async function log(format: string, base: string): Promise<string[]> {
  return linesOf(await gitText('.', 'log', `--format=${format}`, `${base}..HEAD`))
}
