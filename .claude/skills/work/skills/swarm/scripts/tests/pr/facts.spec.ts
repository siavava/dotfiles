import { workflowRun } from '../support/fixture.ts'
import { Cases, RED, type Case } from './cases.ts'
import { SHAPE } from './swarm.ts'

const cases = new Cases('facts')
const { swarm } = cases
const ONE = ['facts', 'api', '1', 'one']
const FIVE = ['facts', 'api', '5', 'five']

const FACTS: Case[] = [
  {
    name: 'too few arguments',
    args: ['facts', '--local', 'api', '1'],
    code: 2,
    has: ['# usage: '],
  },
  {
    name: 'good',
    args: ONE,
    code: 0,
    has: ['== api#1 one CLEAN head=', 'commits:  1 G tester'],
  },
  {
    name: 'agents at work',
    args: ['facts', 'api', '2', 'two'],
    code: 0,
    has: ['agents at work here: '],
  },
  {
    name: 'stacked',
    args: FIVE,
    code: 1,
    has: ['waits for: A1 ', 'commits of the open api#1'],
  },
  {
    name: 'state',
    args: ONE,
    code: 1,
    has: ['!! state MERGED'],
    set: cases.one({ state: 'MERGED' }),
  },
  {
    name: 'branch',
    args: ['facts', 'api', '1', 'two'],
    code: 1,
    has: ['the branch is not two'],
  },
  {
    name: 'base',
    args: ONE,
    code: 1,
    has: ['!! base dev'],
    set: cases.one({ baseRefName: 'dev' }),
  },
  {
    name: 'conflict',
    args: ONE,
    code: 1,
    has: ['GitHub reports a conflict'],
    set: cases.one({ mergeable: 'CONFLICTING' }),
  },
  {
    name: 'a green rerun of a red check',
    args: ONE,
    code: 0,
    has: ['ok=2 skipped=0 pending=0 red=0 total=2'],
    set: cases.one({
      statusCheckRollup: [
        { name: 'unit', conclusion: 'FAILURE', startedAt: '2030-01-01T00:00:00Z' },
        { name: 'unit', conclusion: 'SUCCESS', startedAt: '2030-01-01T01:00:00Z' },
        { name: 'lint', conclusion: 'SUCCESS', startedAt: '2030-01-01T00:00:00Z' },
      ],
    }),
  },
  {
    name: 'pending',
    args: ONE,
    code: 1,
    has: ['ok=1 skipped=2 pending=3 red=1 total=7', '!! 3 checks did not end'],
    set: cases.one({
      statusCheckRollup: [
        ...RED,
        { conclusion: '', state: 'SUCCESS' },
        { conclusion: null, state: 'PENDING' },
        { state: 'EXPECTED' },
        { conclusion: 'SKIPPED' },
        { conclusion: 'NEUTRAL' },
      ],
    }),
  },
  {
    name: 'run did not end',
    args: ONE,
    code: 1,
    has: ['did not end: CI \n'],
    set: cases.one({ runs: [workflowRun({ status: 'queued', conclusion: null })] }),
  },
  {
    name: 'runs not known',
    args: ONE,
    code: 1,
    has: ['no answer about the workflow runs'],
    set: cases.broken('actions/runs'),
  },
  {
    name: 'body asks to wait',
    args: ONE,
    code: 1,
    has: ["!! the body asks to wait: Don't merge this", 'no section What'],
    set: cases.one({
      body: '# Head\r\n\n\n\nDon\u2019t **merge**\nthis. '
        + `${'\u{1f600}'.repeat(200)}\n\nHold it.`,
    }),
  },
  {
    name: 'words of the body',
    args: ONE,
    code: 1,
    has: [
      '!! attribution in the body',
      'tells who asked: A long line of text, and the owner asked for',
    ],
    set: cases.one({
      body: `${SHAPE}\r\nGenerated with a tool\r\nA long line of text, and the owner asked for `
        + 'this change because of a reason that is long\r\n',
    }),
  },
  {
    name: 'labels',
    args: ONE,
    code: 1,
    has: ['labels: bug do-not-merge', 'a label asks to wait'],
    set: cases.one({ labels: [{ name: 'bug' }, { name: 'do-not-merge' }] }),
  },
  {
    name: 'subject file',
    args: ONE,
    code: 1,
    has: ['holds the number', 'subject: (feat): one (#1) (#1)'],
    set: () => swarm.message('1.subject', '(feat): one (#1)\nmore'),
  },
  {
    name: 'long subject',
    args: ONE,
    code: 1,
    has: ['the subject has 73 characters'],
    set: cases.one({ title: `(feat): ${'a'.repeat(60)}` }),
  },
  {
    name: 'a title with accents counts characters',
    args: ONE,
    code: 0,
    has: ['title(42)', 'subject: '],
    set: cases.one({ title: `(feat): a${'é'.repeat(32)}b` }),
  },
  {
    name: 'no message',
    args: ONE,
    code: 1,
    has: ['no squash message at'],
    set: () => swarm.message('1.body', ''),
  },
  {
    name: 'message with trailers',
    args: ONE,
    code: 0,
    has: ['message(4): Text\n'],
    set: () => swarm.message('1.body', '\nText\n\nCo-authored-by: evilalt <a@b.c>\n'),
  },
  {
    name: 'message faults',
    args: ONE,
    code: 1,
    has: [
      'not one paragraph',
      'the message has 6',
      'is a list',
      'attribution in the message',
    ],
    set: () => swarm.message('1.body', `  - ${'a'.repeat(600)}\n12. b\nGenerated with x`),
  },
  {
    name: 'no worktree',
    args: ['facts', 'api', '1', 'none'],
    code: 1,
    has: ['so the branch was not read'],
  },
  {
    name: 'no fetch',
    args: ONE,
    code: 1,
    has: ['!! git fetch failed'],
    set: () => swarm.do(
      'git', '-C', `${swarm.live}/api`, 'remote', 'set-url', 'origin', '/no/such',
    ),
  },
  {
    name: 'head not here',
    args: ONE,
    code: 1,
    has: ['the head is not in the worktree'],
    set: cases.one({ headRefOid: '1'.repeat(40) }),
  },
  {
    name: 'heads not known',
    args: ONE,
    code: 1,
    has: ['the open pull requests are not known'],
    set: cases.broken('pr list'),
  },
  {
    name: 'waits not known',
    args: ONE,
    code: 1,
    has: ['the waits of the package are not known'],
    set: () => swarm.write('notes/packages.json', '{'),
  },
  {
    name: 'fix in progress',
    args: ONE,
    code: 1,
    has: ['a fix can be in progress', '1 files are not committed'],
    set: () => {
      swarm.commit('wt/one/api', 'src/one/late.txt', 'b', '(fix): late')
      swarm.write('wt/one/api/loose.txt', 'x')
    },
  },
  {
    name: 'commits and changes',
    args: ONE,
    code: 1,
    has: [
      'authored commits with no good signature: ',
      'attribution in a commit',
      'columns: 1',
      ' 2 docs/a;',
    ],
    set: () => {
      const long = `${'a'.repeat(100)}\n${'a'.repeat(101)}\n${'é'.repeat(51)}\n`
      const generated = '(docs): x\n\nGenerated with y'
      const tool = 'user.email=tool@example.org'
      swarm.commit('wt/one/api', 'docs/a/one.md', long, generated, '-c', 'commit.gpgsign=false')
      swarm.commit('wt/one/api', 'docs/a/two words.md', 'x\n', '(docs): y')
      swarm.commit('wt/one/api', 'top  file.md', 'x\n', '(docs): z', '-c', tool)
      swarm.commit('wt/one/api', 'src/other', 'x\n', '(docs): z')
      swarm.push('one')
    },
  },
  {
    name: 'behind',
    args: ONE,
    // The branch of api#5 does not hold the new commit.
    code: 1,
    has: ['behind by 1. Folders changed on both sides: . src/one \n'],
    set: () => {
      swarm.commit('wt/one/api', 'mine.txt', 'x\n', '(feat): top')
      swarm.push('one')
      swarm.write('api/theirs.txt', 'x\n')
      swarm.commit('api', 'src/one/b.txt', 'x\n', '(feat): move')
      swarm.do('git', '-C', `${swarm.live}/api`, 'push', '-q', 'origin', 'main')
    },
  },
  {
    name: 'conflicts with the base',
    args: ['facts', 'api', '2', 'two'],
    code: 1,
    has: ['both sides: src/two ', '!! conflicts with origin/main'],
    set: () => {
      swarm.commit('api', 'src/two/a.txt', 'x\n', '(feat): move')
      swarm.do('git', '-C', `${swarm.live}/api`, 'push', '-q', 'origin', 'main')
    },
  },
  {
    name: 'proofs',
    args: ONE,
    code: 1,
    has: ['api-join-x.proof proves another head', 'moved after api-join-x.proof'],
    set: () => {
      const base = swarm.do('git', '-C', `${swarm.live}/api`, 'rev-parse', 'origin/main')
      const good = `base ${base}\nbranch one ${swarm.head('one')}\n`
      swarm.write('scratch/api-join-x.proof', 'base 123\nbranch one 456\n')
      swarm.write('scratch/api-join-good.proof', good)
      swarm.write('scratch/api-join-other.proof', 'base 1\nbranch two 2\n')
    },
  },
  {
    name: 'a proof of a branch with a like name',
    args: ['facts', 'api', '1', 'o.e'],
    code: 1,
    has: ['the branch is not o.e', 'commits:  1 G tester'],
    set: () => {
      swarm.write('wt/o.e/.keep', '')
      swarm.do(
        'git', '-C', `${swarm.live}/api`, 'worktree', 'move',
        `${swarm.live}/wt/one/api`, `${swarm.live}/wt/o.e/api`,
      )
      swarm.write('scratch/api-join-x.proof', 'base 123\nbranch one 456\n')
    },
  },
  {
    name: 'a number that is no number',
    args: ['facts', 'api', 'one', 'one'],
    code: 2,
    has: ["STOP: 'one' is not the number of a pull request"],
  },
  {
    name: 'agents not known',
    args: ONE,
    code: 1,
    has: ['the agents are not known: '],
    set: () => {
      swarm.write('notes/state/state.json', '{"launched": {}, "merged": {}}')
      swarm.write('notes/state/runs.txt', 'wf_gone\n')
    },
  },
  {
    name: 'GitHub is broken',
    args: ONE,
    code: 2,
    has: ['HTTP 502'],
    set: cases.broken('pr view'),
  },
]

cases.describe('facts', FACTS)
