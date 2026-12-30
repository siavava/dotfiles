import { expect } from 'bun:test'
import { chmodSync, mkdirSync, readdirSync, symlinkSync } from 'node:fs'

import {
  describe,
  describeCases,
  test,
  type Row,
} from '../support/git-cases.ts'

describeCases('worktree', (world, check) => {
  describe('make', () => {
    test('two repositories, and a branch that exists in one of them', () => {
      expect(check(['make', 'web:a', 'api:b', 'web:c'], { anyOrder: true }).code).toBe(0)
      expect(check(['make', 'web:a', 'api:d'], { anyOrder: true }).code).toBe(1)
    })

    test('a worktree with a pinned folder and one without', () => {
      expect(check(['make', 'api:pin']).state).toContain(`core.worktree=${world.tree('pin')}`)
      world.configure(config => {
        config.repos.api.pin_worktree = false
      })
      expect(check(['make', 'api:free']).code).toBe(0)
    })

    for (const [title, args, code] of [
      ['a path as slug', ['make', 'api:ok', 'api:../x', 'api:never'], 1],
      ['an unknown repository', ['make', 'api:ok', 'nope:x'], 1],
    ] satisfies Row[]) {
      test(title, () => {
        expect(check(args, { anyOrder: true }).code).toBe(code)
      })
    }

    test('a branch that exists', () => {
      world.branch('one')
      expect(check(['make', 'api:one', 'api:two']).stdout).toStartWith('FAILED one/api\n')
    })

    test('a file in the place of the folder', () => {
      world.write('wt/one', '')
      expect(check(['make', 'api:one']).stdout).toBe('FAILED one/api\n')
    })

    test('a disk with less space than the floor', () => {
      world.configure(config => {
        config.min_free_gib = 99_999_999
      })
      expect(check(['make', 'api:one']).stdout).toContain('and the floor is 99999999')
    })

    test('a floor with a fraction', () => {
      world.configure(config => {
        config.min_free_gib = 99_999_999.5
      })
      expect(check(['make', 'api:one']).stdout).toContain('and the floor is 99999999.5')
      expect(world.has('wt/one')).toBe(false)
    })

    test('a disk that is not known', () => {
      world.configure(config => {
        config.disk_path = '/no/such/disk'
      })
      expect(check(['make', 'api:one']).stdout)
        .toBe('STOP: the free space of /no/such/disk is not known\n')
      expect(world.has('wt/one')).toBe(false)
    })

    test('an origin that does not answer', () => {
      world.move('gh/origin.git', 'gh/away.git')
      expect(check(['make', 'api:one']).code).toBe(1)
    })
  })

  describe('clear', () => {
    test('a package that is done, with build output and a scratch folder', () => {
      const head = world.branch('one')
      world.write('wt/one/api/target/out', 'big')
      world.write('wt/one/api/src/target/out', 'big')
      world.write('scratch/work/one/notes', 'x')
      const { code, stdout, state } = check(['clear', 'api', 'one', '7', head])
      expect(code).toBe(0)
      expect(stdout).toBe('removed the branch one\n')
      expect(state).toMatch(/\.trash\/one-7-\d{10}\/build\/1\/out: big/)
      expect(state).toMatch(/\.trash\/one-7-\d{10}\/scratch\/notes: x/)
      expect(state).toContain('refs/keep/one')
      expect(world.has('wt/one')).toBe(false)
    })

    test('build output with a space in its name', () => {
      world.configure(config => {
        config.clean_ignored = ['My build', 'café']
      })
      const head = world.branch('one')
      world.write('wt/one/api/.gitignore', 'My build/\ncafé/\nbuild/\n')
      world.git(world.tree('one'), 'add', '.gitignore')
      world.git(world.tree('one'), 'commit', '-qm', '(update): ignore')
      const ignoring = world.git(world.tree('one'), 'rev-parse', 'HEAD')
      expect(ignoring).not.toBe(head)
      world.write('wt/one/api/My build/out', 'big')
      world.write('wt/one/api/café/out', 'big')
      world.write('wt/one/api/build/out', 'work')
      expect(check(['clear', 'api', 'one', '7', ignoring]).stdout)
        .toBe('KEPT one: git ignores build/, and it is not build output\n')

      world.move('wt/one/api/build', 'away')
      const { code, state } = check(['clear', 'api', 'one', '7', ignoring])
      expect(code).toBe(0)
      expect(state).toMatch(/\.trash\/one-7-\d{10}\/build\/0\/out: big/)
      expect(state).toMatch(/\.trash\/one-7-\d{10}\/build\/1\/out: big/)
    })

    test('a head above the branch, and a short name of a commit', () => {
      const head = world.branch('one')
      world.branch('two', 'src/two.txt', 'one')
      expect(check(['clear', 'api', 'one', 'solo', 'two']).code).toBe(0)
      expect(check(['clear', 'api', 'two', 'solo', head]).stdout)
        .toContain('holds a commit that is not in the merged head')
    })

    test('no worktree and no branch', () => {
      expect(check(['clear', 'api', 'none', 'x', 'main']).code).toBe(0)
    })

    test('a branch with no worktree', () => {
      world.git(`${world.root}/api`, 'branch', 'loose')
      expect(check(['clear', 'api', 'loose', 'x', 'main']).stdout)
        .toBe('removed the branch loose\n')
    })

    test('a branch with a dot beside a worktree of a like name', () => {
      world.branch('a-b')
      world.git(`${world.root}/api`, 'branch', 'a.b')
      expect(check(['clear', 'api', 'a.b', 'x', 'main']).stdout)
        .toBe('removed the branch a.b\n')
      expect(world.has('wt/a-b/api/.git')).toBe(true)
    })

    test('an agent that works there, and agents that are not known', () => {
      const head = world.branch('one')
      world.agent('one')
      const refusal = 'KEPT one: an agent works there, or the agents are not known\n'
      expect(check(['clear', 'api', 'one', '1', head]).stdout).toBe(refusal)
      world.reset()
      const other = world.branch('one')
      world.write('notes/state/runs.txt', 'wf_gone\n')
      expect(check(['clear', 'api', 'one', '1', other]).stdout).toBe(refusal)
      expect(world.has('wt/one/api/.git')).toBe(true)
    })

    /** Name, the change before the call, and a part of the reason. */
    const kept: [string, () => void, string][] = [
      ['a new file', () => world.write('wt/one/api/left.txt', ''), 'files are not committed'],
      ['an ignored file', () => world.write('wt/one/api/notes.local', ''),
        'git ignores notes.local, and it is not build output'],
      ['an ignored file with a space', () => world.write('wt/one/api/a b/notes.local', ''),
        'git ignores "a b/", and it is not build output'],
      ['more folders', () => {
        world.write('wt/one/shots/a', '')
        world.write('wt/one/B', '')
        world.write('wt/one/.hidden', '')
      }, `also holds: .hidden B shots \n`],
      ['a detached head', () => {
        world.git(world.tree('one'), 'checkout', '-q', '--detach')
      }, 'the worktree is not on the branch'],
      ['a later commit', () => {
        world.commit(world.tree('one'), 'x', 'x', '(fix): x')
      }, 'holds a commit that is not in the merged head'],
      ['a folder with no worktree', () => world.move('wt/one/api', 'wt/one/other'),
        'holds no worktree of api'],
      ['a worktree that git does not know', () => world.write('wt/one/api/.git', 'gitdir: /no'),
        'the worktree is not on the branch'],
    ]

    for (const [title, change, reason] of kept) {
      test(`keeps ${title}`, () => {
        const head = world.branch('one')
        change()
        const { code, stdout } = check(['clear', 'api', 'one', '1', head])
        expect(code).toBe(1)
        expect(stdout).toContain(reason)
        expect(world.has('wt/one')).toBe(true)
      })
    }

    test('a trash that does not take the folder', () => {
      const head = world.branch('one')
      world.write('wt/.trash', 'a file')
      expect(check(['clear', 'api', 'one', '1', head]).stdout)
        .toBe('KEPT one: the move failed\n')
    })

    for (const [title, args, code] of [
      ['a bad slug', ['clear', 'api', '..', '1', 'main'], 2],
      ['a bad word', ['clear', 'api', 'one', 'a/b', 'main'], 2],
      ['an unknown repository', ['clear', 'nope', 'one', '1', 'main'], 2],
      ['an unknown head', ['clear', 'api', 'one', '1', 'none'], 1],
      ['an empty head', ['clear', 'api', 'one', '1', ''], 1],
    ] satisfies Row[]) {
      test(title, () => {
        expect(check(args).code).toBe(code)
      })
    }
  })

  describe('later', () => {
    test('no list and an empty list', () => {
      expect(check(['later']).code).toBe(0)
      world.write('notes/state/later.txt', '')
      expect(check(['later']).stdout).toMatch(/^trash: 0 folders kept, free: \d+ GiB\n$/)
    })

    test('clears what is done and keeps the other rows', () => {
      const one = world.branch('one')
      const two = world.branch('two')
      const three = world.branch('three')
      world.agent('two')
      world.write('notes/state/later.txt', [
        `api two 2 ${two}`,
        `api three 3 ${three}`,
        `api one 1 ${one}`,
        `api one 1 ${one}`,
        '',
        `  api   three  3   ${three} `,
        `nope x 1 ${one}`,
      ].join('\n'))
      const { code, stdout } = check(['later'])
      expect(code).toBe(0)
      expect(stdout).toContain('cleared api one\n')
      expect(stdout).toContain('still there: api two\n')
      expect(world.read('notes/state/later.txt')).toContain(`api two 2 ${two}`)
      expect(world.read('notes/state/later.txt')).not.toContain('api one')
    })
  })

  describe('trash', () => {
    const now = Math.floor(Date.now() / 1000)
    const day = 24 * 3600

    /** Fills the trash with old, new and foreign folders. */
    function fill(): void {
      for (const name of [
        `old-1-${now - day - 60}`,
        `new-2-${now - day + 600}`,
        `now-3-${now}`,
        'foreign',
        `.hidden-1-${now - 9 * day}`,
        `a b-1-${now - 9 * day}`,
        'short-123456789',
      ]) {
        world.write(`wt/.trash/${name}/build/0/out`, 'x')
        world.write(`wt/.trash/${name}/worktree/api/a`, 'x')
      }

      world.write('outside/keep', 'x')
      world.write(`wt/.trash/file-1-${now - 9 * day}`, 'x')
      symlinkSync(`${world.root}/outside`, `${world.root}/wt/.trash/link-1-${now - 9 * day}`)
      symlinkSync(`${world.root}/outside`, `${world.root}/wt/.trash/old-1-${now - day - 60}/in`)
    }

    test('one day, and a number of hours', () => {
      fill()
      expect(check(['trash']).stdout).toStartWith('trash: 2 folders kept')
      expect(readdirSync(`${world.root}/wt/.trash/now-3-${now}`)).toEqual(['worktree'])
      expect(world.has('outside/keep')).toBe(true)
      expect(check(['trash', '0']).stdout).toStartWith('trash: 0 folders kept')
      expect(world.has('wt/.trash/foreign/build')).toBe(true)
    })

    for (const hours of ['1h', 'none', '-1']) {
      test(`refuses the hours "${hours}"`, () => {
        // The first call makes the scratch and the state folder.
        world.call('worktree.ts', ['trash'])
        fill()
        const before = world.entries()
        const now = check(['trash', hours])
        expect(now.code).toBe(2)
        expect(now.stdout).toBe('')
        expect(now.stderr)
          .toBe(`the number of hours is not a whole number: ${hours}\n`)
        expect(world.entries()).toEqual(before)
      })
    }

    test('a folder that does not permit the removal', () => {
      const name = `old-1-${now - 2 * day}`
      world.write(`wt/.trash/${name}/a/stays`, 'x')
      world.write(`wt/.trash/${name}/b/goes`, 'x')
      mkdirSync(`${world.root}/wt/.trash/${name}/c`)
      chmodSync(`${world.root}/wt/.trash/${name}/a`, 0o555)
      const { code } = check(['trash'])
      expect(code).toBe(0)
      expect(world.has(`wt/.trash/${name}/a/stays`)).toBe(true)
      expect(world.has(`wt/.trash/${name}/b`)).toBe(false)
    })
  })

  test('the usage and a wrong configuration', () => {
    expect(check([]).code).toBe(2)
    expect(check(['make']).code).toBe(2)
    expect(check(['clear', 'api', 'one', '1']).code).toBe(2)
    expect(check(['trash'], { env: { SWARM_CONFIG: '/no/file.json' } }).code).toBe(2)
  })
})
