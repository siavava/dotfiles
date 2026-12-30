/**
 * The question "does an agent work in this worktree?" to `agents.ts on`. It is
 * a program of its own, so a crash there cannot look like an answer.
 */
import { terminal } from '@skills/common/output'
import { run, type Sink } from '@skills/common/process'

import { sibling } from '#sibling'

/** The answer of `agents.ts on`. */
export interface AgentsAnswer {
  /**
   * `yes` and `no` are certain. `maybe` means that the transcripts do not tell
   * it. `broken` means that the script gave no answer.
   */
  kind: 'yes' | 'no' | 'maybe' | 'broken'
  stdout: string
  /** The error text, only when `stderr` is `'keep'`. */
  stderr: string
}

/** Tells if the output of `agents.ts on` is the line for "no agent". */
export function saysNoAgent(stdout: string, slug: string): boolean {
  return stdout.trimEnd() === `no agent works in ${slug}`
}

/**
 * Reads an answer. "No" needs the exit code 1 together with its text: bun also
 * ends with 1 when a file of the script does not load.
 */
export function answerIn(
  code: number,
  stdout: string,
  slug: string,
): AgentsAnswer['kind'] {
  if (code === 0) {
    return 'yes'
  }

  if (code === 1 && saysNoAgent(stdout, slug)) {
    return 'no'
  }

  return stdout.startsWith('not known: ') ? 'maybe' : 'broken'
}

/** Asks which agents work in the worktree of a slug. */
export async function askAgents(
  slug: string,
  sink: Sink = 'inherit',
): Promise<AgentsAnswer> {
  const { code, stdout, stderr } = await run(
    [...sibling('agents'), 'on', slug],
    { stderr: sink },
  )

  return { kind: answerIn(code, stdout, slug), stdout, stderr }
}

/**
 * Tells if it is certain that no agent works in the worktree of a slug. Only
 * then a script can change something there. With `'inherit'` the answer also
 * goes to the terminal.
 */
export async function noAgentWorks(
  slug: string,
  sink: 'inherit' | 'drop',
): Promise<boolean> {
  const { kind, stdout } = await askAgents(slug, sink)

  if (sink === 'inherit') {
    terminal.write(stdout)
  }

  return kind === 'no'
}
