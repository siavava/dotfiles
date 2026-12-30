#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * Check a sub-session's branch before it lands. Prints one line per check,
 * "ok", "WARN" or "FAIL". Exit codes: 1 a check failed, 2 wrong arguments.
 *
 * usage: check-branch.ts <worktree> [--base <ref>] [--pr <n> --repo <owner/name>]
 *
 * Checks: the branch name, the base is an ancestor, each commit's signature,
 * identity and subject, attribution and em-dashes in messages, the width of
 * added lines, and processes that name the worktree. With --pr: the title,
 * the head branch and the body.
 */
import { checkPullNumber } from '@skills/common/numbers'
import { runMain, WrongInput } from '@skills/common/output'
import { usage } from '@skills/common/usage'

import {
  checkBase,
  checkBranchName,
  checkMessages,
  checkProcesses,
  checkPullRequest,
  checkSignatures,
  checkSubjects,
  checkWidth,
  Report,
} from '#check-branch'
import { enterFolder } from '#folder'

interface Options {
  base: string
  pr: string
  repo: string
}

function readOptions(args: readonly string[]): Options {
  const options: Options = { base: 'origin/main', pr: '', repo: '' }

  for (let index = 0; index < args.length; index += 2) {
    const name = args[index]?.replace(/^--/, '') ?? ''

    if (!args[index]?.startsWith('--') || !isOption(name)) {
      throw new WrongInput(`unknown option ${args[index]}`)
    }

    const value = args[index + 1]

    if (value === undefined) {
      throw new WrongInput(`no value after --${name}`)
    }

    if (name === 'pr') {
      checkPullNumber(value)
    }

    options[name] = value
  }

  return options
}

function isOption(name: string): name is keyof Options {
  return name === 'base' || name === 'pr' || name === 'repo'
}

async function main(): Promise<number> {
  const [worktree, ...rest] = process.argv.slice(2)

  if (!worktree) {
    usage()
  }

  const { base, pr, repo } = readOptions(rest)
  enterFolder(worktree)

  const report = new Report()
  await checkBranchName(report)
  const count = await checkBase(report, base)
  await checkSignatures(report, base, count)
  await checkSubjects(report, base)
  await checkMessages(report, base)
  await checkWidth(report, base)
  await checkProcesses(report, worktree)

  if (pr !== '') {
    await checkPullRequest(report, pr, repo)
  }

  return report.failed ? 1 : 0
}

if (import.meta.main) {
  await runMain(main)
}
