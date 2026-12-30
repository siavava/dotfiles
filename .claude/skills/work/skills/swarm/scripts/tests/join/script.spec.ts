import { beforeEach, expect } from 'bun:test'

import {
  describe,
  describeCases,
  test,
  type Row,
} from '../support/git-cases.ts'
import type { CallOptions } from '../support/git-world.ts'

describeCases('join', (world, check) => {
  const api = `${world.root}/api`
  const joined = 'wt/join-x/api'

  /** Commits on the base branch and pushes it. */
  function moveMain(file = 'src/main.txt'): string {
    const head = world.commit(api, file, 'main', '(feat): add a file on main')
    world.git(api, 'push', '-q', 'origin', 'main')
    return head
  }

  describe('prove', () => {
    beforeEach(() => {
      world.branch('one')
      world.branch('two')
      moveMain()
    })

    const prove = (args: string[], options?: CallOptions) =>
      check(['prove', 'api', 'join-x', ...args], options)

    test('the text of two branches, and then the proof of the same join', () => {
      const text = prove(['one', 'two'])
      expect(text.code).toBe(0)
      expect(text.stdout).toMatch(/holds two \w{8}\nthe text merges. This is not a proof/)
      const proof = prove(['one', 'two', '--', 'test', '-e', 'src/main.txt'])
      expect(proof.code).toBe(0)
      expect(proof.stdout).toContain('PROVEN tree')
      expect(world.read('scratch/api-join-x.proof')).toEndWith('command test -e src/main.txt\n')
    })

    test('two branches that pass alone and fail together', () => {
      const check = ['bash', '-c', 'seq 20; echo end >&2; ! { [ -e src/one ] && [ -e src/two ]; }']
      const { code, stdout } = prove(['one', 'two', '--', ...check])
      expect(code).toBe(1)
      expect(stdout).toContain('FAILED on the combined tree: bash -c seq 20')
      expect(stdout).toEndWith('\n19\n20\nend\n')
      expect(stdout).not.toContain('\n6\n7\n')
      expect(world.has('scratch/api-join-x.proof')).toBe(false)
    })

    test('a failure removes the proof of an earlier call', () => {
      prove(['one', 'two', '--', 'true'])
      expect(world.has('scratch/api-join-x.proof')).toBe(true)
      prove(['one', 'two', '--', 'false'])
      expect(world.has('scratch/api-join-x.proof')).toBe(false)
    })

    test('the folder, the input and the variables of the command', () => {
      const text = 'cat; echo "$PWD|$OLDPWD|$HOLD_RE|'
        + '$GIT_TERMINAL_PROMPT|$GH_PROMPT_DISABLED"; exit 3'
      const { stdout } = prove(['one', 'two', '--', 'bash', '-c', text])
      expect(stdout).toContain(`${world.root}/${joined}||(do not`)
      prove(['one', 'two', '--', 'printenv', 'OLDPWD', 'PWD'])
      expect(world.read('scratch/api-join-x.log')).toStartWith(`${world.root}\n`)
    })

    for (const program of ['no-such-program', '/etc/hosts']) {
      test(`a program that does not start: ${program}`, () => {
        expect(prove(['one', 'two', '--', program]).code).toBe(1)
      })
    }

    test('a script with no first line for a program', () => {
      world.program('plain', 'echo text; exit 1\n')
      expect(prove(['one', 'two', '--', 'plain']).stdout).toEndWith(': plain\ntext\n')
    })

    test('a command that changes files', () => {
      expect(prove(['one', 'two', '--', 'touch', 'new']).stdout)
        .toEndWith('STOP: the command changed files\n')
      expect(prove(['one', 'two']).stdout).toContain('STOP: files are not committed in')
    })

    test('a limit of time that is no number proves nothing', () => {
      prove(['one', 'two'])
      const env = { PROVE_MINUTES: 'word' }
      const { code, stdout, stderr } = prove(['one', 'two', '--', 'true'], { env })
      expect(code).toBe(2)
      expect(stdout).not.toContain('PROVEN')
      expect(stderr).toBe('PROVE_MINUTES is not a whole number: word\n')
      expect(world.has('scratch/api-join-x.proof')).toBe(false)
    })

    test('a limit of time that no timer can hold proves nothing', () => {
      prove(['one', 'two'])
      const env = { PROVE_MINUTES: '40000' }
      const { code, stdout, stderr } = prove(['one', 'two', '--', 'true'], { env })
      expect(code).toBe(2)
      expect(stdout).not.toContain('PROVEN')
      expect(stderr).toBe('PROVE_MINUTES is over 35791 minutes: 40000\n')
    })

    test('a conflict, and the same line after its resolution', () => {
      world.branch('three', 'src/one/a.txt')
      const { code, stdout } = prove(['one', 'three'])
      expect(code).toBe(1)
      expect(stdout).toContain('CONFLICT with three in: src/one/a.txt \n')
      expect(prove(['one', 'three']).stdout).toContain('files are not committed')
      world.write(`${joined}/src/one/a.txt`, 'both\n')
      world.git(`${world.root}/${joined}`, 'commit', '-qam', '(chore): join')
      expect(prove(['one', 'three', '--', 'true']).code).toBe(0)
    })

    test('a join that holds another branch, or a branch that moved back', () => {
      world.branch('three')
      prove(['one', 'two'])
      expect(prove(['one', 'three']).stdout).toContain('also holds two')
      const tree = world.tree('one')
      world.git(tree, 'commit', '-q', '--amend', '--no-edit', '-m', '(feat): again')
      world.git(tree, 'push', '-qf', 'origin', 'HEAD:refs/heads/one')
      expect(prove(['one', 'two']).stdout).toContain('one no longer holds')
    })

    test('a worktree with no list', () => {
      world.branch('join-x')
      expect(prove(['one', 'two']).stdout).toContain('STOP: no list of what')
    })

    test('an unknown branch', () => {
      expect(prove(['one', 'none', '--', 'true']).stdout)
        .toEndWith('STOP: no branch origin/none\n')
    })

    test('a worktree that git cannot make', () => {
      world.git(api, 'branch', 'join-x')
      expect(prove(['one', 'two']).stdout).toBe('FAILED join-x/api\n')
    })

    test('a merge prefix', () => {
      world.configure(config => {
        config.merge_prefix = '(chore): '
      })
      expect(prove(['one', 'two']).state).toContain('G (chore): merge two into join-x')
    })

    test('an origin that does not answer', () => {
      world.move('gh/origin.git', 'gh/away.git')
      expect(prove(['one', 'two']).stdout).toBe('STOP: git fetch failed\n')
    })

    test('a base branch that does not exist', () => {
      world.configure(config => {
        config.repos.api.base = 'none'
      })
      expect(prove(['one', 'two']).code).toBe(1)
    })
  })

  describe('squash', () => {
    let lower = ''
    let squash = ''

    /** Branch five stands on one, main moves, and one merges. */
    beforeEach(() => {
      world.branch('one')
      world.branch('five', 'src/five.txt', 'one')
      lower = world.commit(world.tree('one'), 'src/one/late.txt', 'late', '(fix): late')
      world.push('one')
      moveMain()
      world.pullRequest(1, 'one')
      squash = world.squash(1, 'one', lower)
    })

    const join = (one = lower, two = squash) => check(['squash', 'api', 'five', one, two])

    test('joins the squash after another commit on main', () => {
      const { code, stdout } = join()
      expect(code).toBe(0)
      expect(stdout).toMatch(/joined at \w+ G\n src\/five.txt \| 1 \+\n 1 file changed/)
      expect(join().code).toBe(0)
    })

    test('a commit that is not the squash, and commits that do not exist', () => {
      expect(join(lower, `${squash}^`).stdout)
        .toContain('STOP: the squash is not the lower branch plus the base')
      expect(join(lower, 'none').stdout).toContain('STOP: no commit none')
      expect(join('none').code).toBe(1)
    })

    test('an agent, a change and no worktree', () => {
      world.agent('five')
      expect(join().stdout).toBe('build five in wf_one\nSTOP: an agent works in five, '
        + 'or the agents are not known\n')
      world.write('session/subagents/workflows/wf_one/journal.jsonl', '')
      world.write('wt/five/api/new', '')
      expect(join().stdout).toContain('STOP: files are not committed\n')
      expect(check(['squash', 'api', 'none', lower, squash]).code).toBe(1)
    })

    test('a conflict with the lower branch', () => {
      world.commit(world.tree('five'), 'src/one/late.txt', 'mine', '(feat): mine')
      const { code, stdout } = join()
      expect(code).toBe(1)
      expect(stdout).toContain('CONFLICT with the last head of the lower branch in: ')
    })
  })

  for (const [title, args, code] of [
    ['same with more', ['same', 'api', 'join-x', 'y'], 2],
    ['squash with less', ['squash', 'api', 'five', 'x'], 2],
    ['a bad slug', ['same', 'api', '../x'], 2],
    ['no name after join-', ['same', 'api', 'join-'], 1],
    ['no proof', ['same', 'api', 'join-x'], 1],
  ] satisfies Row[]) {
    test(title, () => {
      expect(check(args).code).toBe(code)
    })
  }
})
