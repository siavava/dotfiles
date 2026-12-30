/**
 * The tests of worktree, join and land with expected values. Each file with
 * tests has one `expected/<script>.json`, and `json-expected.ts` tells how to
 * record it again.
 */
import {
  afterAll,
  beforeEach,
  describe as bunDescribe,
  setDefaultTimeout,
  test as bunTest,
} from 'bun:test'

import { asLines, Expected } from './json-expected.ts'
import { changedEntries, Marks } from './worktree-marks.ts'
import { World, type CallOptions, type Compared } from './worktree-world.ts'

let path: readonly string[] = []
let current = ''

/** As `describe` of bun. It adds its title to the name of each test in it. */
export function describe(title: string, body: () => void): void {
  const inner = [...path, title]

  bunDescribe(title, () => {
    const outer = path
    path = inner
    body()
    path = outer
  })
}

/** As `test` of bun. The records of its checks have the name of the test. */
export function test(title: string, body: () => void): void {
  const name = [...path, title].join(' > ')

  bunTest(title, () => {
    current = name
    body()
  })
}

/** Returns the name of the test that runs. */
function currentTest(): string {
  return current
}

/** A call with its title and its exit code. */
export type Row = [title: string, args: string[], code: number]

/** Runs one script on a swarm, and compares what it did with the record. */
type Check = (args: readonly string[], options?: CallOptions) => Compared

class Recorder {
  private readonly expected: Expected
  private marks: Marks

  constructor(private readonly script: string, private readonly world: World) {
    this.expected = new Expected(script)
    this.marks = this.newMarks()
  }

  /** Puts the swarm back to its start. The commits get new numbers. */
  reset(): void {
    this.world.reset()
    this.marks = this.newMarks()
  }

  finish(): void {
    this.world.remove()
    this.expected.finish()
  }

  /**
   * Compares the exit code, stdout, stderr, and each change of the files, the
   * refs, the worktrees and the checkouts. Returns the result with no marks.
   */
  check(args: readonly string[], options: CallOptions = {}): Compared {
    const { marks, world } = this
    const before = world.entries()
    marks.refresh()
    marks.apply(textOf(before))

    const ended = world.call(`${this.script}.ts`, args, options.env, options.cwd)
    const after = world.entries()
    marks.refresh()

    const lines = (text: string): string[] => {
      const all = asLines(marks.apply(text))
      return options.anyOrder ? all.sort() : all
    }

    this.expected.check(currentTest(), {
      code: ended.code,
      stdout: lines(ended.stdout),
      stderr: lines(ended.stderr),
      changes: changedEntries(before, after, marks),
    })
    return { ...ended, state: textOf(after) }
  }

  private newMarks(): Marks {
    const { root } = this.world
    return new Marks(root, [`${root}/api`, `${root}/web`, `${root}/gh/origin.git`])
  }
}

function textOf(entries: Record<string, string>): string {
  return Object.entries(entries).map(([name, text]) => `${name}: ${text}`).join('\n')
}

/** Describes the tests of one script. Each test starts with a fresh swarm. */
export function describeCases(
  script: string,
  body: (world: World, check: Check) => void,
): void {
  bunDescribe(`${script}.ts`, () => {
    setDefaultTimeout(60_000)
    const world = new World()
    const recorder = new Recorder(script, world)
    beforeEach(() => recorder.reset())
    afterAll(() => recorder.finish())
    body(world, (args, options) => recorder.check(args, options))
  })
}
