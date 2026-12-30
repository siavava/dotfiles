import { beforeEach, expect } from 'bun:test'
import { rmSync } from 'node:fs'

import type { Fixture } from '../support/fixture.ts'
import { describe, describeCases, test } from '../support/git-cases.ts'
import { BODY, type Compared } from '../support/git-world.ts'

describeCases('land', (world, check) => {
  const api = `${world.root}/api`
  let head = ''

  beforeEach(() => {
    head = world.branch('one')
    world.pullRequest(1, 'one')
  })

  /** Lands the pull request of "one" with the options before the arguments. */
  const land = (options: string[] = [], ids: string[] = []): Compared =>
    check([...options, 'api', '1', 'one', head, 'adds one', ...ids])

  function setPullRequest(fields: Fixture): void {
    world.pullRequest(1, 'one', fields)
  }

  function askFirst(): void {
    world.configure(config => {
      config.repos.api.merge = 'ask'
    })
  }

  describe('the merge', () => {
    test('merges, levels, records, clears and logs', () => {
      const { code, stdout, state } = land()
      expect(code).toBe(0)
      expect(stdout).toMatch(/^api#1 merged as \w{8}, branch head \w{8}\nremoved the branch one\n/)
      expect(stdout).toContain('READY A2')
      expect(world.git(api, 'log', '-1', '--format=%s')).toBe('(feat): add one (#1)')
      expect(world.read('notes/OPERATOR.md'))
        .toMatch(/ merged api#1 \w{8}: \[A1\] adds one\. Worktree removed \n$/)
      expect(state).toContain('refs/keep/one')
      expect(world.has('wt/one')).toBe(false)
    })

    test('several packages, and a branch with no package', () => {
      expect(land([], ['A1', 'A3']).code).toBe(0)
      expect(world.read('notes/OPERATOR.md')).toContain(': [A1 A3] adds one.')

      const other = world.branch('other')
      world.pullRequest(2, 'other')
      const { stdout } = check(['api', '2', 'other', other, 'more'])
      expect(stdout).toContain('no package recorded\n')
      expect(world.read('notes/OPERATOR.md')).toMatch(/merged api#2 \w{8}: more\. /)
    })

    test('the word of the user', () => {
      askFirst()
      expect(land().stdout)
        .toBe('api#1 STOP: this merge needs the word of the user: --word "<the user\'s words>"\n')
      expect(land(['--word', '']).code).toBe(1)
      expect(land(['--word', 'merge "it"']).code).toBe(0)
      expect(world.read('notes/OPERATOR.md'))
        .toEndWith('Worktree removed The user: "merge "it""\n')
    })

    test('a text that can be a request to wait', () => {
      setPullRequest({ body: `${BODY}\n\nConflicting rows cannot be merged by the old code.` })
      const { code, stdout } = land()
      expect(code).toBe(1)
      expect(stdout).toMatch(/^\?\? can be a request to wait: .*\napi#1 STOP: the merge check/)
      expect(land(['--not-a-wait', 'about rows', '--word', 'go']).code).toBe(0)
      expect(world.read('notes/OPERATOR.md'))
        .toEndWith('The user: "go" Read as no wait: about rows\n')
    })

    test('a request to wait has no option', () => {
      setPullRequest({ body: `Do not merge this yet.\n\n${BODY}` })
      expect(land(['--not-a-wait', 'x', '--word', 'y']).stdout).toMatch(/^!! .*\napi#1 STOP/)
    })

    test('a head that moved, and a short hash', () => {
      const old = head
      world.commit(world.tree('one'), 'src/one/b.txt', 'b', '(feat): more')
      world.push('one')
      expect(land().stdout).toBe('api#1 STOP: the live head is not the one that you read\n')
      head = old.slice(0, 8)
      expect(land().stdout).toBe('api#1 STOP: give the full hash of the head that you read\n')
    })

    test('a wrong package and a source that is not solo', () => {
      expect(land([], ['A9']).stdout).toBe('api#1 STOP: a package id is wrong\n')
      expect(land([], ['P1']).code).toBe(1)
      expect(land([], ['A1 A3']).code).toBe(0)
    })

    test('a local proof', () => {
      const local = {
        statusCheckRollup: [
          { conclusion: 'SUCCESS', status: 'COMPLETED' },
          { conclusion: 'FAILURE', status: 'COMPLETED' },
        ],
        check_runs: [{ status: 'completed', conclusion: 'failure', id: 20, name: 'unit' }],
        comments: [{
          user: { login: 'tester' },
          body: `LOCAL VERIFIED ${head}\n- \`unit\`: exit 0\nRESULT: ALL PASS`,
        }],
      }
      setPullRequest(local)
      expect(land(['--local']).stdout).toContain('needs the word of the user')
      expect(land(['--word', 'yes']).stdout).toContain('!! a check is red')
      expect(land(['--word', 'yes', '--local']).code).toBe(0)
    })

    /** Puts code before the stand-in for gh. `call` is `pr view`, `pr merge`, … */
    function beforeGh(code: string): void {
      world.move('bin/gh', 'bin/real-gh')
      world.program('gh', `#!/usr/bin/env -S bun --no-env-file --config=/dev/null
import { spawnSync } from 'node:child_process'
import { existsSync, writeFileSync, writeSync } from 'node:fs'

const root = process.env.FAKE_GH + '/..'
const args = process.argv.slice(2)
const call = args.slice(0, 2).join(' ')
${code}
const { status } = spawnSync(root + '/bin/real-gh', args, { stdio: 'inherit' })
process.exit(status ?? 1)
`)
    }

    test('GitHub refuses the merge', () => {
      beforeGh(`
if (call === 'pr merge') {
  writeSync(1, 'a\\nb\\nc\\n')
  writeSync(2, 'the merge is not permitted')
  process.exit(1)
}
`)
      expect(land().stdout).toBe('b\nc\nthe merge is not permittedapi#1 STOP: state OPEN. '
        + 'When it is merged, use --after\n')
    })

    test('GitHub does not answer after the merge', () => {
      beforeGh(`
if (call === 'pr view' && existsSync(root + '/done')) {
  writeSync(2, 'no answer\\n')
  process.exit(1)
}

if (call === 'pr merge') {
  writeFileSync(root + '/done', '')
}
`)
      const { code, stdout, stderr } = land()
      expect([code, stderr]).toEqual([1, 'no answer\n'])
      expect(stdout).toBe('api#1 STOP: state not known. When it is merged, use --after\n')
      rmSync(`${world.root}/done`)
      expect(land(['--after']).code).toBe(0)
    })
  })

  describe('after the merge', () => {
    beforeEach(() => {
      world.squash(1, 'one', head)
    })

    const after = (ids: string[] = []): Compared => land(['--after'], ids)

    test('does the other steps, and a second call logs nothing more', () => {
      expect(land().stdout).toContain('STOP')
      expect(after().code).toBe(0)
      const ledger = world.read('notes/OPERATOR.md')
      const { code, stdout } = after()
      expect(code).toBe(0)
      expect(stdout).toContain('the ledger already has the merge\n')
      expect(world.read('notes/OPERATOR.md')).toBe(ledger)
    })

    test('an agent still works there', () => {
      world.agent('one')
      expect(after().stdout).toContain('KEPT one: an agent works there')
      expect(world.read('notes/state/later.txt')).toBe(`api one 1 ${head}\n`)
      expect(world.read('notes/OPERATOR.md')).toContain('The worktree stays for now')
      expect(world.has('wt/one/api/.git')).toBe(true)
    })

    test('a clone on another branch, with no branch or with changes', () => {
      world.git(api, 'checkout', '-q', '-b', 'mine')
      expect(after().stdout).toContain('!! the clone is on mine or has changes')
      world.git(api, 'checkout', '-q', '--detach')
      expect(after().stdout).toContain('!! the clone is on no branch or has changes')
      world.git(api, 'checkout', '-q', 'main')
      world.write('api/README.md', 'changed\n')
      expect(after().stdout).toContain('!! the clone is on main or has changes')
    })

    test('a clone with a commit of its own', () => {
      world.commit(api, 'src/own.txt', 'own', '(feat): own')
      expect(after().stdout).toContain('!! the clone was not levelled\n')
    })

    test('a clone that the script must not move', () => {
      world.configure(config => {
        config.repos.api.level_clone = false
      })
      const before = world.git(api, 'rev-parse', 'HEAD')
      expect(after().code).toBe(0)
      expect(world.git(api, 'rev-parse', 'HEAD')).toBe(before)
    })

    test('an origin that does not answer', () => {
      world.git(api, 'remote', 'set-url', 'origin', '/no/such/origin')
      expect(after().stdout).toContain('!! git fetch failed\n')
    })

    test('a ledger that does not exist', () => {
      rmSync(`${world.root}/notes/OPERATOR.md`)
      const { code, stderr } = after()
      expect(code).toBe(0)
      expect(stderr).toContain('OPERATOR.md: No such file or directory\n')
    })
  })

  test('the usage and wrong arguments', () => {
    expect(check(['api', '1', 'one', head]).code).toBe(2)
    expect(check(['--word']).code).toBe(2)
    expect(check(['--local', '--not-a-wait']).code).toBe(2)
    expect(check(['api', '1', '../one', head, 'x']).stdout)
      .toBe("STOP: '../one' is not a slug\n")
    expect(check(['api', '#1', 'one', head, 'x']).code).toBe(2)
    expect(check(['nope', '1', 'one', head, 'x']).code).toBe(2)
  })
})
