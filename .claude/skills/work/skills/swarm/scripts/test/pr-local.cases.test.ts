import { Cases, GOOD_PROOF, RED, type Case } from './pr-cases.ts'

const cases = new Cases('local')
const LOCAL = ['facts', '--local', 'api', '1', 'one']

const LOCAL_PROOF: Case[] = [
  {
    name: 'good',
    args: LOCAL,
    code: 0,
    has: ['local proof: 1 jobs'],
    set: cases.proof(GOOD_PROOF),
  },
  { name: 'none red', args: LOCAL, code: 1, has: ['local proof: 0 jobs'] },
  {
    name: 'other account',
    args: LOCAL,
    code: 1,
    has: ['no comment LOCAL VERIFIED'],
    set: cases.proof(GOOD_PROOF, 20, 'x'),
  },
  {
    name: 'no pass',
    args: LOCAL,
    code: 1,
    has: ['no comment LOCAL'],
    set: cases.proof('LOCAL VERIFIED HEAD\n`unit`'),
  },
  {
    name: 'a newer comment with no pass',
    args: LOCAL,
    code: 1,
    has: ['no comment LOCAL VERIFIED', 'does not name unit'],
    set: () => {
      cases.proof(GOOD_PROOF)()
      const body = `LOCAL VERIFIED ${cases.swarm.head('one')}\nRESULT: 1 FAILED`
      cases.swarm.pulls(pulls => {
        pulls['1']!.comments.push({ user: { login: 'tester' }, body })
      })
    },
  },
  {
    name: 'ran',
    args: LOCAL,
    code: 1,
    has: ['unit ran and ended with failure'],
    set: cases.proof(GOOD_PROOF, 23),
  },
  {
    name: 'not named, and one more is red',
    args: LOCAL,
    code: 1,
    has: ['does not name unit', '2 checks are red, and 1 of them are jobs'],
    set: () => {
      cases.proof('LOCAL VERIFIED HEAD\nRESULT: ALL PASS')()
      cases.one({ statusCheckRollup: [...RED, { state: 'ERROR' }] })()
    },
  },
  {
    name: 'no checks',
    args: LOCAL,
    code: 1,
    has: ['the checks are not known'],
    set: cases.broken('check-runs'),
  },
  {
    name: 'no account',
    args: LOCAL,
    code: 1,
    has: ['the account is not known'],
    set: cases.broken('api user'),
  },
  {
    name: 'no comments and no jobs',
    args: LOCAL,
    code: 1,
    has: ['no comment LOCAL VERIFIED', 'unit ran and ended'],
    set: () => {
      cases.proof(GOOD_PROOF)()
      cases.broken('comments', 'actions/jobs')()
    },
  },
]

cases.describe('facts --local', LOCAL_PROOF)
