/**
 * The tests of pr.ts with expected values. Each file with tests has one
 * `expected/<part>.json`, and `support/expected.ts` tells how to record it
 * again.
 */
import { afterAll, describe, expect, test } from 'bun:test'

import type { Ended } from '@skills/common/testing'

import { asLines, Expected } from '../support/expected.ts'
import { changedEntries, Marks } from '../support/marks.ts'
import { Swarm } from './swarm.ts'

/** One call of pr.ts. */
export interface Case {
  name: string
  args: string[]
  code: number
  /** Each text must be in stdout and stderr together. */
  has?: string[]
  /** Changes the swarm before the call. */
  set?: () => void
  env?: Record<string, string>
}

/** The states of the check list of a pull request with one red check. */
export const RED = [{ conclusion: 'SUCCESS' }, { conclusion: 'FAILURE' }]

/** The comment that proves the job `unit`. `HEAD` stands for the head. */
export const GOOD_PROOF = 'LOCAL VERIFIED HEAD\n- `unit`: exit 0\nRESULT: ALL PASS'

/** A check run. */
export const check = (
  id: number,
  name: string,
  conclusion: string | null,
  status = 'completed',
) => ({ id, name, conclusion, status })

/** A swarm for the cases of one file, and the record of their results. */
export class Cases {
  readonly swarm = new Swarm()
  /** The file that `ready` reads. */
  readonly watchFile = `${this.swarm.live}/watch.txt`
  private readonly expected: Expected

  constructor(part: string) {
    this.expected = new Expected('pr', part)

    afterAll(() => {
      this.swarm.remove()
      this.expected.finish()
    })
  }

  /** Changes the first pull request. */
  one(fields: Record<string, any>): () => void {
    return () => this.swarm.pulls(pulls => Object.assign(pulls['1']!, fields))
  }

  /** Sets a red pull request with a proof of the account. */
  proof(text: string, job = 20, login = 'tester'): () => void {
    return () => this.one({
      statusCheckRollup: RED,
      check_runs: [check(11, 'lint', 'success'), check(job, 'unit', 'failure')],
      comments: [
        { user: { login: 'other' }, body: 'hello' },
        { user: null, body: 'a ghost' },
        { user: { login }, body: text.replace('HEAD', this.swarm.head('one')) },
      ],
    })()
  }

  /** Makes each call of gh fail that holds one of the texts. */
  broken(...texts: string[]): () => void {
    return () => this.swarm.write('gh/broken', texts.join('\n'))
  }

  /** Adds a test for each case. */
  describe(title: string, cases: readonly Case[]): void {
    describe(title, () => {
      for (const item of cases) {
        test(item.name, () => this.checkCase(`${title} > ${item.name}`, item), 60_000)
      }
    })
  }

  /** Compares the exit code, stdout and stderr with the record. */
  checkEnded(name: string, { code, stdout, stderr }: Ended): void {
    const marks = this.newMarks()
    this.expected.check(name, {
      code,
      stdout: asLines(marks.apply(stdout)),
      stderr: asLines(marks.apply(stderr)),
    })
  }

  private checkCase(name: string, item: Case): void {
    const { swarm } = this
    swarm.reset()
    item.set?.()
    const before = swarm.files()
    const now = swarm.run('pr.ts', item.args, item.env)
    const all = now.stdout + now.stderr

    for (const text of item.has ?? []) {
      expect(all).toContain(text)
    }

    expect(now.code).toBe(item.code)

    const marks = this.newMarks()
    this.expected.check(name, {
      code: now.code,
      stdout: asLines(marks.apply(now.stdout)),
      stderr: asLines(marks.apply(now.stderr)),
      // The marks change the order of the calls.
      calls: now.calls.map(call => marks.apply(call)).filter(Boolean).sort(),
      changes: changedEntries(before, now.files, marks),
    })
  }

  /** Gives the commits their numbers: main, then each branch, new to old. */
  private newMarks(): Marks {
    const { live } = this.swarm
    const marks = new Marks(live, [`${live}/api`])
    marks.refresh()

    for (const branch of ['origin/main', 'main', 'one', 'two', 'five']) {
      marks.apply(this.swarm.do('git', '-C', `${live}/api`, 'log', '--format=%H', branch))
    }

    return marks
  }
}
