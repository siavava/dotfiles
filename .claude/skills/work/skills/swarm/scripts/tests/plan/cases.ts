/** The cases of plan.ts: the arguments, the files and the exit code of each. */
import { makeFolder } from '@skills/common/testing'

import { LEDGER, type Entry, type Files } from './world.ts'

export const folder = makeFolder()
export const root = `${folder}/swarm`

function entry(slug: string, fields: Entry = {}): Entry {
  return { repo: 'api', slug, needs: [], owns: [`src/${slug}/**`], ...fields }
}

/** The packages of most cases. */
export const PACKAGES = {
  A1: entry('one', { hours: 2 }),
  A2: entry('two', { needs: ['A1'], hours: 5 }),
  A3: entry('three'),
  A4: entry('four', { needs: ['A2', 'USER:flip'], owns: ['src/one/a'] }),
  A5: entry('five', { needs: ['A1'], owns: ['src/five.txt'] }),
  P1: entry('measure', { owns: ['none'], kind: 'solo' }),
  A12: entry('twelve'),
}

const WEB = {
  gh: 'example-org/web',
  clone: `${folder}/web`,
  min_checks: 1,
  ci_wait_minutes: 1,
  gates: 'none',
}

function stateOf(merged: Entry = {}, launched: Entry = {}): Entry {
  return { launched, merged, slots: {} }
}

/** A text of packages, since an object of JavaScript changes the order. */
const NUMBERS = `{
  "12": {"repo": "api", "slug": "l", "owns": ["l"], "hours": 1.5},
  "b": {"repo": "api", "slug": "b", "owns": ["b"], "hours": 1.5, "needs": ["1"]},
  "1": {"repo": "api", "slug": "a", "owns": ["a"], "hours": 1.5},
  "2": {"repo": "api", "slug": "c", "owns": ["c"], "hours": 1.5, "needs": ["12"]}
}`

function runFile(block: unknown, end = '\n// CONFIG:END'): string {
  return `// CONFIG:BEGIN\nconst CONFIG = ${JSON.stringify(block, null, 2)}${end}\n`
}

export const RUN = runFile({ packages: [{ id: 'A3' }, { id: 'A1' }], heavySlots: 2 })

/** Name, arguments, files and exit code. `crash` marks an error that no code expects. */
export type Case = [string, string[], Files, number, 'crash'?]

const LOADING: Case[] = [
  ['no command', [], { packages: PACKAGES }, 2],
  ['a name of an object field', ['constructor'], { packages: PACKAGES }, 2],
  ['one argument too many', ['check', 'x'], { packages: PACKAGES }, 2],
  ['restore with an argument', ['restore', 'x'], { packages: PACKAGES }, 2],
  ['done with no id', ['done', 'api#1'], { packages: PACKAGES }, 2],
  ['id with one argument', ['id', 'api'], { packages: PACKAGES }, 2],
  ['broken packages', ['check'], { packages: '{"a": 1,}' }, 2],
  ['no package file', ['next'], { config: { packages: `${root}/none/x` } }, 2],
  ['a list of packages', ['check'], { packages: '[]' }, 1, 'crash'],
  ['a text as package', ['check'], { packages: { A1: 'x' } }, 1, 'crash'],
  ['a broken state', ['open'], { state: '{' }, 2],
  ['a state with no merged', ['open'], { state: { launched: {} } }, 2],
  ['restore of a broken state', ['restore'], { state: '[]' }, 2],
  ['no state and no ledger', ['next'], { packages: PACKAGES, ledger: null }, 2],
  [
    'a state and no ledger',
    ['next'],
    { packages: PACKAGES, ledger: null, state: stateOf() },
    0,
  ],
  ['check with no ledger', ['check'], { packages: PACKAGES, ledger: null }, 2],
  ['a lost state with only an answer', ['next'], {
    packages: PACKAGES,
    ledger: `${LEDGER}- 2026-01-02 03:05 answer "USER:flip": "yes"\n`,
  }, 2],
  ['a lost state with only starts', ['next'], {
    packages: PACKAGES,
    more: { 'notes/state/runs.txt': 'wf_a\n' },
  }, 2],
  ['a lost state with only ended starts', ['next'], {
    packages: PACKAGES,
    more: { 'notes/state/runs.txt': '' },
  }, 2],
  ['a new swarm with a worktree', ['next'], {
    packages: PACKAGES,
    more: { 'wt/one/api/.git': 'gitdir: x\n' },
  }, 0],
  ['no state folder', ['next'], { packages: PACKAGES, stateFolder: false }, 0],
  [
    'a ledger that is not UTF-8',
    ['next'],
    { packages: PACKAGES, ledger: new Uint8Array([0xff, 0x0a]) },
    1,
    'crash',
  ],
]

const CHECKS: Case[] = [
  ['a cycle', ['check'], {
    packages: {
      ...PACKAGES,
      A2: entry('two', { needs: ['A4'] }),
      A3: entry('three', { owns: ['src/one/b'] }),
    },
  }, 1],
  ['bad fields', ['check'], {
    packages: {
      A1: {},
      A2: { repo: null, slug: null, owns: null },
      A3: { repo: 'web', slug: '', owns: [] },
      A4: { repo: 5, slug: 'four', owns: {} },
      A5: { repo: true, slug: 'five', owns: 0 },
      A6: entry('six', { needs: ['A9', 'USER:x', 'user:y'] }),
      A7: entry('six'),
      A8: entry('join-a'),
      'A 9': entry('a b'),
      'A:10': entry('a\n'),
      'é1': entry('é'),
      'xé²_.-': entry('sé²_.-'),
      '-a': entry('.a'),
    },
    noScope: ['A1', 'A6'],
  }, 1],
  ['an id that is a path', ['check'], { packages: { '/a/b': entry('x') } }, 1],
  ['a null in the waits', ['check'], {
    packages: { A1: entry('one', { needs: null }) },
  }, 1, 'crash'],
  ['shared paths', ['check'], {
    config: { 'repos.web': WEB },
    packages: {
      A1: entry('one', { owns: ['src/**', 'a?c', 'lib/x'] }),
      A2: entry('two', { owns: ['src/two/[ab]', 'a?c', 'lib/xy', 'b'] }),
      A3: entry('three', { owns: ['src/{a,b}'], needs: ['A1'] }),
      A4: entry('four', { owns: ['src/a'], needs: ['A3', 'A2'] }),
      A5: entry('five', { owns: ['src/a'], repo: 'web' }),
      A6: entry('six', { owns: ['**'], repo: 'web' }),
      A7: entry('seven', { owns: ['src/a'] }),
      A8: entry('eight', { owns: 'src' }),
    },
    state: stateOf({ A7: 'api#1' }),
  }, 1],
  ['ids that are numbers', ['check'], { packages: NUMBERS }, 1],
]

const ORDER: Case[] = [
  ['path of a finished plan', ['path'], {
    packages: { A1: entry('one') },
    state: stateOf({ A1: 'api#1' }),
  }, 0],
  ['path with merged packages', ['path'], {
    packages: PACKAGES,
    state: stateOf({ A2: 'api#2', A1: 'api#1' }),
  }, 0],
  ['a text as hours', ['next'], {
    packages: { A1: entry('one', { hours: '2' }) },
  }, 1, 'crash'],
  ['next', ['next'], { packages: PACKAGES }, 0],
  ['next with a state', ['next'], {
    packages: PACKAGES,
    state: stateOf({ A1: 'api#1', P1: 'solo:wf_a' }, { A3: 'wf_a', A1: 'wf_a' }),
  }, 0],
  ['next with many waits', ['next'], {
    packages: {
      A1: entry('a', { needs: ['USER:a', 'USER:b', 'USER:c'] }),
      A2: entry('b', { needs: ['USER:a', 'USER:b'], repo: null }),
      A3: { needs: ['X'], hours: 1 },
    },
  }, 0],
  ['next with number ids', ['next'], { packages: NUMBERS }, 0],
  ['next with a cycle', ['next'], {
    packages: { A1: entry('a', { needs: ['A2'] }), A2: entry('b', { needs: ['A1'] }) },
  }, 2],
  ['open with nothing', ['open'], { packages: PACKAGES }, 0],
  ['open', ['open'], {
    packages: PACKAGES,
    state: stateOf({ A1: 'x' }, { P1: 'wf_a', A1: 'wf_a', X: 'wf_a', A2: 'wf_b' }),
  }, 0],
  ['open in the order of the state', ['open'], {
    packages: NUMBERS,
    state: '{"launched":{"b":"w","12":"w","2":"w","1":"w"},"merged":{}}',
  }, 0],
  ['open with a package without slug', ['open'], {
    packages: { A1: entry('one'), A2: { repo: 'api', owns: [] } },
    state: stateOf({}, { A1: 'wf_a', A2: 'wf_a' }),
  }, 1, 'crash'],
  ['id of two packages', ['id', 'api', 'x'], {
    packages: { B: entry('x'), A: entry('x') },
  }, 0],
  ['id of no package', ['id', 'web', 'two'], { packages: PACKAGES }, 0],
  ['waits after a merge', ['waits', 'api', 'four'], {
    packages: PACKAGES,
    state: stateOf({ A2: 'api#1' }),
  }, 0],
]

const RECORDS: Case[] = [
  ['launched on a state with no slots', ['launched', 'wf_b-2', `${root}/run.js`], {
    packages: PACKAGES,
    state: { merged: { é: '\u{1f600}"\\\n\u007f' }, launched: { A3: 'wf_a' }, x: [1, [], {}] },
    more: { 'run.js': RUN.replaceAll('\n', '\r\n'), 'notes/state/runs.txt': 'wf_a\n' },
  }, 0],
  ['launched with a bad run id', ['launched', 'wf_a b', `${root}/run.js`], {
    packages: PACKAGES,
    more: { 'run.js': RUN },
  }, 2],
  ['launched with no such file', ['launched', 'wf_a', `${root}/none.js`], {
    packages: PACKAGES,
  }, 1, 'crash'],
  ['launched with another script', ['launched', 'wf_a', `${root}/run.js`], {
    packages: PACKAGES,
    more: { 'run.js': 'const x = 1\n' },
  }, 2],
  ['launched with the end mark in a line', ['launched', 'wf_a', `${root}/run.js`], {
    packages: PACKAGES,
    more: { 'run.js': runFile({ packages: [], heavySlots: 1 }, ' // CONFIG:END') },
  }, 2],
  ['launched with no package', ['launched', 'wf_a', `${root}/run.js`], {
    packages: PACKAGES,
    more: { 'run.js': runFile({ packages: [], heavySlots: 1 }) },
  }, 2],
  ['launched with unknown packages', ['launched', 'wf_a', `${root}/run.js`], {
    packages: PACKAGES,
    more: {
      'run.js': runFile({ packages: [{ id: 'X' }, { id: 'A1' }, { id: 'Y' }], heavySlots: 1 }),
    },
  }, 2],
  ['launched with no slots', ['launched', 'wf_a', `${root}/run.js`], {
    packages: PACKAGES,
    more: { 'run.js': runFile({ packages: [{ id: 'A1' }] }) },
  }, 1, 'crash'],
  ['launched with no id', ['launched', 'wf_a', `${root}/run.js`], {
    packages: PACKAGES,
    more: { 'run.js': runFile({ packages: [{}], heavySlots: 1 }) },
  }, 1, 'crash'],
  ['launched with no state folder', ['launched', 'wf_a', `${root}/run.js`], {
    packages: PACKAGES,
    more: { 'run.js': RUN },
    stateFolder: false,
  }, 0],
  ['done', ['done', 'api#12', 'A2', 'A1'], {
    packages: PACKAGES,
    state: stateOf({ A3: 'api#1' }, { A2: 'wf_a' }),
  }, 0],
  ['done that the ledger already has', ['done', 'api#12', 'A2', 'A1'], {
    packages: PACKAGES,
    state: stateOf(),
    ledger: `${LEDGER}- 2026-01-02 03:05 merged api#12 abc: [A2 A1] adds two. é\n`,
  }, 0],
  ['done that the ledger has in part', ['done', 'api#12', 'A2', 'A1'], {
    packages: PACKAGES,
    state: stateOf(),
    ledger: `${LEDGER}- 2026-01-02 03:05 merged api#12 abc: [A2] adds two.\n`
      + '- 2026-01-02 03:06 delivered api#12: [A1]\n'
      + '- 2026-01-02 03:07 delivered api#13: [A1]\n',
  }, 0],
  ['landed writes no ledger line', ['landed', 'api#12', 'A1'], { packages: PACKAGES }, 0],
  ['landed of a wrong id', ['landed', 'api#12', 'A9'], { packages: PACKAGES }, 2],
  ['done makes the state folder', ['done', 'api#1', 'A1'], {
    packages: PACKAGES,
    stateFolder: false,
  }, 0],
  ['done solo with no ledger', ['done', 'solo:wf_a', 'P1'], {
    packages: PACKAGES,
    state: stateOf(),
    ledger: null,
  }, 0],
  ['done of an unknown id', ['done', 'api#1', 'A9', 'A1', 'A8'], { packages: PACKAGES }, 2],
  ['done of an object field', ['done', 'toString#1', 'A1'], { packages: PACKAGES }, 2],
  ['done with no number', ['done', 'api#', 'A1'], { packages: PACKAGES }, 2],
  ['done with two marks', ['done', 'api#1#2', 'A1'], { packages: PACKAGES }, 2],
  ['done with a bad solo source', ['done', 'solo:x', 'P1'], { packages: PACKAGES }, 2],
  ['done of a package by a run', ['done', 'solo:wf_a', 'A1'], { packages: PACKAGES }, 2],
  ['check-done', ['check-done', 'api#12', 'A1', 'A2'], { packages: PACKAGES }, 0],
  ['check-done of a wrong id', ['check-done', 'api#12', 'A9'], { packages: PACKAGES }, 2],
  ['answer with odd characters', ['answer', 'USER:flip', ' "é"\t\n\\ \u{1f600}\u2028\u007f '], {
    packages: PACKAGES,
    state: stateOf(),
  }, 0],
  ['answer with no words', ['answer', 'USER:flip', ' \u00a0\u3000\n'], { packages: PACKAGES }, 2],
  ['answer of an unknown gate', ['answer', 'USER:x', 'yes'], { packages: PACKAGES }, 2],
  ['answer of a package', ['answer', 'A1', 'yes'], { packages: PACKAGES }, 2],
]

/** Ledger lines that hold a state, and lines that only look like it. */
const HISTORY = [
  '# Operator ledger',
  '- 2026-01-02 03:04 merged api#1 abc one: [A1 A9] (feat): x: [A3]',
  '- 2026-01-02 03:05 delivered solo:wf_a: [P1]',
  '- 2026-01-02 03:05 merged api#7: [A5\u00a0A12]',
  '- 2026-01-02 03:06 answer "USER:flip": "yes: \\"\\u00e9\\""',
  '- 2026-01-02 03:06 answer "USER:other": "no" more',
  '- 2026-01-02 03:07 merged api#2 two [A2]',
  ' - 2026-01-02 03:07 merged api#2 two: [A2]',
  '- 2026-01-02 03:08 merged api#3 a:b: [A3]',
  'text\u2028- 2026-01-02 03:09 merged api#4 four: [A4]',
  '- 2026-01-02 03:10 merged api#5 again: [A1]',
].join('\n')

const RESTORES: Case[] = [
  ['restore', ['restore'], { packages: PACKAGES, ledger: HISTORY }, 0],
  ['restore with Windows line ends', ['restore'], {
    packages: PACKAGES,
    ledger: HISTORY.replaceAll('\n', '\r\n'),
    stateFolder: false,
  }, 0],
  ['restore of nothing', ['restore'], { packages: PACKAGES }, 0],
  ['restore with no ledger', ['restore'], { packages: PACKAGES, ledger: null }, 2],
  ['restore of a broken answer', ['restore'], {
    packages: PACKAGES,
    ledger: '- 2026-01-02 03:04 answer "a": "b": "c"\n',
  }, 2],
  ['restore of a state with only starts', ['restore'], {
    packages: PACKAGES,
    more: { 'notes/state/runs.txt': 'wf_a\n' },
  }, 0],
]

function pull(number: number, headRefName: string, title: string, body: unknown = ''): Entry {
  return { number, headRefName, title, body }
}

const PULLS = JSON.stringify([
  pull(12, 'twelve', '(feat): add twelve', 'Holds A3 also.'),
  pull(13, 'other', 'A1-x, xA2, A5_ and éA4', null),
  pull(14, 'x', 'P1', 'A12\nA1.'),
])

export const TWO_REPOS = {
  packages: {
    A1: entry('one'),
    W1: entry('one', { repo: 'web' }),
    W2: entry('w', { repo: 'web' }),
  },
  config: { 'repos.web': WEB },
}

function transcript(slug: string): string {
  return `${JSON.stringify({ type: 'user', message: `${root}/wt/${slug}/api` })}\n`
}

const STARTED = '{"type":"started","agentId":"a","label":"build P1"}\n'
const WF_A = 'session/subagents/workflows/wf_a'

/** Files of a solo package that started in the run wf_a. */
function solo(more: Record<string, string>): Files {
  return {
    packages: { P1: entry('measure', { kind: 'solo' }) },
    state: stateOf({}, { P1: 'wf_a' }),
    more: { 'answers/api.json': '[]', 'notes/state/runs.txt': 'wf_a\n', ...more },
  }
}

const AUDITS: Case[] = [
  ['audit with no sign', ['audit'], {
    packages: PACKAGES,
    more: { 'answers/api.json': '[]' },
  }, 0],
  ['audit of the pull requests', ['audit'], {
    packages: PACKAGES,
    more: { 'answers/api.json': PULLS },
  }, 1],
  ['audit skips a recorded package', ['audit'], {
    packages: PACKAGES,
    state: stateOf({ A3: 'x', A12: 'x' }),
    more: { 'answers/api.json': PULLS },
  }, 1],
  ['audit of the ledger', ['audit'], {
    packages: { 'A.1': entry('one'), 'A+2': entry('two') },
    state: stateOf(),
    ledger: `x merged Ax1\n  - it merged A.1 ${'\u{1f600}'.repeat(90)}\nmerged A.1\n`
      + 'was merged A+2 and A.1\n',
    more: { 'answers/api.json': '[]' },
  }, 1],
  ['audit of two repositories', ['audit'], {
    ...TWO_REPOS,
    more: {
      'answers/web.json': JSON.stringify([pull(1, 'one', 'A1'), pull(2, 'w', 'W1')]),
      'answers/api.json': JSON.stringify([pull(3, 'one', 'W2')]),
    },
  }, 1],
  ['audit with an error of gh', ['audit'], {
    packages: PACKAGES,
    more: { 'answers/api.err': `\n ${'é'.repeat(300)}\n`, 'answers/api.code': '4' },
  }, 2],
  ['audit with a broken answer', ['audit'], {
    packages: PACKAGES,
    more: { 'answers/api.json': 'no' },
  }, 2],
  ['audit with an unknown repository', ['audit'], {
    packages: { A1: entry('one', { repo: 'none' }) },
  }, 2],
  ['audit with no ledger', ['audit'], {
    packages: PACKAGES,
    state: stateOf(),
    ledger: null,
    more: { 'answers/api.json': '[]' },
  }, 2],
  ['audit of an ended solo run', ['audit'], solo({
    [`${WF_A}/journal.jsonl`]: `${STARTED}{"type":"result","agentId":"a"}\n`,
    [`${WF_A}/agent-a.jsonl`]: transcript('measure'),
  }), 1],
  ['audit of a solo run at work', ['audit'], solo({
    [`${WF_A}/journal.jsonl`]: STARTED,
    [`${WF_A}/agent-a.jsonl`]: transcript('measure'),
  }), 0],
  ['audit of a solo run in another worktree', ['audit'], solo({
    [`${WF_A}/journal.jsonl`]: STARTED,
    [`${WF_A}/agent-a.jsonl`]: transcript('other'),
  }), 1],
  ['audit of a solo run that is not sure', ['audit'], solo({
    [`${WF_A}/journal.jsonl`]: STARTED,
  }), 0],
  ['audit with no transcripts of the run', ['audit'], solo({}), 1, 'crash'],
  ['audit of a solo package that did not start', ['audit'], {
    ...solo({}),
    state: stateOf(),
  }, 0],
]

/** The cases by group. Two groups can have a case with the same name. */
export const GROUPS: Record<string, Case[]> = {
  loading: LOADING,
  checks: CHECKS,
  order: ORDER,
  records: RECORDS,
  restores: RESTORES,
  audits: AUDITS,
}
