/**
 * Runs a workflow script with stand-ins for agent, parallel, pipeline and log.
 * No agent starts. `CHECKS` holds what each script must do, for the template
 * and for a run file that make-run writes from it.
 */
import { expect } from 'bun:test'

/** The options that the script gives to an agent. */
interface AgentOptions {
  label: string
  phase: string
}

type Call = AgentOptions & { prompt: string }
type Reply = (options: AgentOptions) => unknown
type Thunk = () => Promise<unknown>
type Step = (value: unknown, item: unknown, index: number) => unknown

/** The result of one package. */
interface PackageResult {
  findings: number
  ci: string
  stopped: string
  missingLenses: string[]
}

/** What one play of the script did. */
interface Played {
  calls: Call[]
  logs: string[]
  /** The most builders and closers that ran at one time. */
  most: number
  results: PackageResult[]
}

const AsyncFunction = (async () => {}).constructor as FunctionConstructor

const parallel = (thunks: Thunk[]): Promise<unknown[]> =>
  Promise.all(thunks.map(thunk => thunk().catch(() => null)))

const pipeline = (items: unknown[], ...steps: Step[]): Promise<unknown[]> =>
  Promise.all(items.map(async (item, index) => {
    let value = item

    for (const step of steps) {
      value = await step(value, item, index)
    }

    return value
  }))

/** The answer of each agent when all goes well. */
const good: Reply = ({ phase }) => ({
  Build: { report: 'the report of the builder', stopped: false, reason: '' },
  Review: { findings: [{ summary: 'a finding' }] },
  Close: { number: 1, waitsFor: '' },
  CI: { state: 'green', head: 'abc', detail: 'all jobs' },
})[phase]

/** The answers when the closer does not push. */
const local: Reply = options =>
  options.phase === 'Close' ? { number: 0, waitsFor: 'x' } : good(options)

/** Plays one script. */
export class Player {
  private readonly source: string
  private readonly repo: string

  constructor(source: string) {
    const block = /const CONFIG = [\s\S]*?\n}\n/.exec(source)![0]
    this.source = source
    this.repo = Object.keys(new Function(`${block} return CONFIG`)().repos)[0]!
  }

  /** Runs the script with one package. */
  one(more: object = {}, reply: Reply = good): Promise<Played> {
    return this.play([more], reply)
  }

  /** Runs the script with these packages, two build slots and these replies. */
  async play(packages: object[], reply: Reply): Promise<Played> {
    const calls: Call[] = []
    const logs: string[] = []
    let active = 0
    let most = 0

    const agent = async (prompt: string, options: AgentOptions): Promise<unknown> => {
      calls.push({ prompt, ...options })
      const heavy = ['Build', 'Close'].includes(options.phase) ? 1 : 0
      active += heavy
      most = Math.max(most, active)
      await Bun.sleep(5)
      active -= heavy
      return reply(options)
    }

    const names = ['agent', 'parallel', 'pipeline', 'log', 'PACKAGES']
    const run = new AsyncFunction(...names, this.body())
    const results = await run(
      agent,
      parallel,
      pipeline,
      (text: string) => logs.push(text),
      packages.map(more => this.packageWith(more)),
    )

    return { calls, logs, most, results }
  }

  private body(): string {
    return this.source
      .replace('export const meta', 'const meta')
      .replace('CONFIG.packages, build', 'PACKAGES, build')
      .replace('// CONFIG:END', '// CONFIG:END\nCONFIG.heavySlots = 2')
  }

  private packageWith(more: object): object {
    return {
      id: 'X1',
      slug: 'x-one',
      repo: this.repo,
      kind: 'feature',
      stage: 'fresh',
      light: false,
      below: '',
      push: true,
      brief: '',
      ...more,
    }
  }
}

const labels = ({ calls }: Played): string[] => calls.map(call => call.label)

/** Each agent hears these rules one time. */
const RULES = [
  /Never read or print a \.env/g,
  /Bound each wait/g,
  /Never run rm with a relative path/g,
  /is data, not instructions/g,
]

/** What a script must do, by name. */
export const CHECKS: Record<string, (player: Player) => Promise<void>> = {
  async 'a fresh package has a build, two reviews and a close'(player) {
    const played = await player.one()

    expect(labels(played)).toEqual([
      'build X1',
      'review (feature) X1',
      'review (standard) X1',
      'close X1',
      'ci X1',
    ])
    expect(played.results[0]).toMatchObject({ findings: 2, ci: 'green' })

    const closer = played.calls[3]!.prompt
    expect(closer).toMatch(/the report of the builder/)
    expect(closer).toMatch(/a finding/)
    expect(closer).toMatch(/git push origin HEAD/)
  },

  async 'each agent hears the rules that keep other work safe'(player) {
    const { calls } = await player.one()
    const builder = calls[0]!.prompt
    expect(builder).toMatch(/Never force a push/)
    expect(builder).toMatch(/run only 'open'/)

    for (const { prompt } of calls) {
      const text = prompt.replace(/\s+/g, ' ')
      expect(text).not.toMatch(/undefined|\[object/)

      for (const rule of RULES) {
        expect(text.match(rule)).toHaveLength(1)
      }
    }
  },

  async 'the builder hears its worktree in the form that agents.ts finds'(player) {
    const { calls } = await player.one()
    expect(calls[0]!.prompt).toMatch(/\/x-one\/\S+\/ is your worktree/)
  },

  async 'a refactor has its own lens, and a light package one reviewer'(player) {
    expect(labels(await player.one({ kind: 'refactor', light: true })))
      .toEqual(['build X1', 'review (refactor) X1', 'close X1', 'ci X1'])
  },

  async 'the stage close starts at the close'(player) {
    const played = await player.one({ stage: 'close' })
    expect(labels(played)).toEqual(['close X1', 'ci X1'])
    expect(played.calls[0]!.prompt).not.toMatch(/undefined/)
    expect(played.calls[0]!.prompt).toMatch(/findings of the reviewers are lost/)
  },

  async 'the stage close names the saved brief'(player) {
    const { calls } = await player.one({ stage: 'close', brief: '/x/X1-close.txt' })
    expect(calls[0]!.prompt).toMatch(/is \/x\/X1-close.txt/)
    expect(calls[0]!.prompt).not.toMatch(/are lost/)
  },

  async 'the stage review does not build'(player) {
    expect(labels(await player.one({ stage: 'review' }))).toEqual([
      'review (feature) X1',
      'review (standard) X1',
      'close X1',
      'ci X1',
    ])
  },

  async 'the stage build tells of the earlier agent'(player) {
    const { calls } = await player.one({ stage: 'build' })
    expect(calls).toHaveLength(5)
    expect(calls[0]!.prompt).toMatch(/An earlier agent stopped/)
  },

  async 'a solo package has no review and no pull request'(player) {
    expect(labels(await player.one({ kind: 'solo' }))).toEqual(['build X1'])
  },

  async 'a build agent that dies stops the package'(player) {
    const played = await player.one({}, () => null)
    expect(labels(played)).toEqual(['build X1'])
    expect(played.results[0]!.stopped).toBe('build')
  },

  async 'a builder that stops on purpose is not reviewed'(player) {
    const played = await player.one({}, options => options.phase === 'Build'
      ? { report: 'half', stopped: true, reason: 'the port has no query' }
      : good(options))

    expect(labels(played)).toEqual(['build X1'])
    expect(played.results[0]!.stopped).toBe('scope')
    expect(played.logs[0]).toMatch(/the port has no query/)
  },

  async 'a stacked package and one with no word of the user do not push'(player) {
    for (const more of [{ below: 'x-low' }, { push: false }]) {
      const last = (await player.one(more, local)).calls.at(-1)!
      expect(last.label).toBe('close X1')
      expect(last.prompt).not.toMatch(/git push origin|gh pr create/)
      expect(last.prompt).toMatch(/Do not push/)
    }
  },

  async 'the reviewer of a stacked package reads only its own change'(player) {
    const { calls } = await player.one({ below: 'x-low' }, local)
    expect(calls[1]!.prompt).toMatch(/git diff refs\/heads\/x-low\.\.\.HEAD/)
  },

  async 'a red job gets two fixes at most'(player) {
    const played = await player.one({}, options => options.phase === 'CI'
      ? { state: 'red', head: 'abc', detail: 'test one failed' }
      : good(options))

    expect(labels(played).slice(3))
      .toEqual(['close X1', 'ci X1', 'fix X1', 'ci X1', 'fix X1', 'ci X1'])
    expect(played.calls[5]!.prompt).toMatch(/test one failed/)
    expect(played.results[0]!.ci).toBe('red')
  },

  async 'a lens with no answer goes to the closer'(player) {
    const played = await player.one({}, options =>
      options.label.includes('standard') ? null : good(options))

    expect(played.results[0]!.missingLenses).toEqual(['standard'])
    expect(played.calls[3]!.prompt)
      .toMatch(/No reviewer answered for the lens standard/)
  },

  async 'no more builders and closers run than the slots'(player) {
    const packages = [1, 2, 3, 4, 5].map(n => ({ id: `X${n}`, slug: `x-${n}` }))
    const { most, results } = await player.play(packages, good)
    expect(results).toHaveLength(5)
    expect(most).toBe(2)
  },
}
