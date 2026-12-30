/** The combined tree, the merge, and the branch that stands on a merged one. */
import {
  ended,
  exists,
  SHAPE,
  show,
  started,
  value,
  type World,
} from './world.ts'

/** Two branches beside "one", and a commit on main before its squash. */
function moveMain(world: World): void {
  world.commit(world.tree('two'), 'src/two/a.txt', 'a', '(feat): add two')
  world.push('two')
  world.commit(
    world.tree('twelve'),
    'src/twelve/a.txt',
    'a',
    '(feat): add twelve',
  )
  world.push('twelve')
  world.commit(world.clone, 'src/main.txt', 'm', '(feat): add a file on main')
  world.git(world.clone, 'push', '-q', 'origin', 'main')
}

/** Each branch passes alone, and the two fail together. */
function joinCases(world: World): void {
  const prove = (...args: string[]) => () =>
    world.run('join.ts', 'prove', 'api', ...args)
  const notBoth = 'const { existsSync: has } = require("node:fs");'
    + 'process.exit(has("src/one") && has("src/two") ? 1 : 0)'

  world.step(() => moveMain(world))
  world.check(
    'join-needs-name',
    1,
    /'two' is not a name join-/,
    prove('two', 'three', 'one'),
  )
  world.check(
    'join-one-branch',
    1,
    /two branches or more/,
    prove('join-x', 'one', '--', 'true'),
  )
  world.check('join-text', 0, /not a proof/, prove('join-x', 'one', 'two'))
  world.check(
    'join-fails',
    1,
    /FAILED on the combined tree/,
    prove('join-x', 'one', 'two', '--', process.execPath, '-e', notBoth),
  )
  world.check(
    'join-proven',
    0,
    /PROVEN tree/,
    prove('join-x', 'one', 'two', '--', 'test', '-e', 'src/main.txt'),
  )
  world.check(
    'join-holds-more',
    1,
    /also holds two/,
    prove('join-x', 'one', 'twelve', '--', 'true'),
  )
}

/** The merge needs the words of the user and the exact head. */
function landCases(world: World): void {
  const land = (options: string[], ...ids: string[]) => () =>
    world.run(
      'land.ts',
      ...options,
      'api',
      '1',
      'one',
      world.headOf('one'),
      'adds one',
      ...ids,
    )

  world.step(() => world.configure('repos.api.merge', 'ask'))
  world.check(
    'land-asks',
    1,
    /needs the word of the user/,
    land(['--not-a-wait', 'text']),
  )
  world.check(
    'land-wrong-id',
    1,
    /a package id is wrong/,
    land([], 'USER:flip'),
  )
  world.check(
    'land',
    0,
    /READY A2/,
    land(['--word', 'merge it', '--not-a-wait', 'it is about rows']),
  )
  world.step(() => world.configure('repos.api.merge', 'green'))
}

function landedCases(world: World): void {
  const line = 'merged api#1 .*\\[A1\\] adds one. Worktree removed '
    + 'The user: "merge it"'

  world.check('land-ledger', 0, new RegExp(line), () =>
    show(`${world.notes}/OPERATOR.md`))
  world.check('worktree-gone', 1, /(?:)/, () => exists(`${world.root}/wt/one`))
  world.check('branch-gone', 1, /(?:)/, () =>
    world.program([
      'git',
      '-C',
      world.clone,
      'rev-parse',
      '-q',
      '--verify',
      'refs/heads/one',
    ]))
  world.check('clone-level', 0, /add one \(#1\)/, () =>
    value(world.git(world.clone, 'log', '-1', '--format=%s')))
  world.check('join-differs', 1, /NOT the proven tree/, () =>
    world.run('join.ts', 'same', 'api', 'join-x'))
}

/** The stacked branch joins the squash, also after another commit on main. */
function squashCases(world: World): void {
  let kept = ''
  let squash = ''
  const join = (end = '') =>
    world.run('join.ts', 'squash', 'api', 'five', kept, `${squash}${end}`)

  world.step(() => {
    kept = world.git(world.clone, 'rev-parse', 'refs/keep/one')
    squash = world.git(world.clone, 'rev-parse', 'origin/main')
  })
  world.check('squash-wrong', 1, /STOP: the squash is not/, () => join('^'))

  world.step(() => {
    world.journal('wf_two', started('e', 'close A5'))
    world.brief('wf_two', 'e', 'Close', 'five')
  })
  world.check(
    'squash-agent',
    1,
    /STOP: an agent works in five/,
    () => join(),
  )

  world.step(() => world.journal('wf_two', ended('e')))
  world.check('join-squash', 0, /joined at/, () => join())
  world.check('squash-diff', 0, /^src\/five.txt $/, () => {
    const files = world.git(
      world.tree('five'),
      'diff',
      '--name-only',
      'origin/main',
      'HEAD',
    )
    return value(`${files}\n`.replaceAll('\n', ' '))
  })

  world.step(() => world.push('five'))
  world.check('stack-free', 0, /== api#5 five/, () =>
    world.run('pr.ts', 'facts', 'api', '5', 'five'))
}

/** This merge gives the proven tree. The clone stands on another branch. */
function secondMergeCases(world: World): void {
  let mine = ''

  world.step(() => {
    world.git(world.clone, 'checkout', '-q', '-b', 'mine', 'HEAD^')
    mine = world.git(world.clone, 'rev-parse', 'mine')
    world.pr(2, 'two', '(feat): add two', SHAPE)
  })
  world.check(
    'proof-note',
    0,
    /base branch moved after api-join-x.proof/,
    () => world.run('pr.ts', 'facts', 'api', '2', 'two'),
  )
  world.check('land-behind', 0, /the clone is on mine/, () =>
    world.run('land.ts', 'api', '2', 'two', world.headOf('two'), 'adds two'))
  world.check('branch-kept', 0, () => new RegExp(mine), () =>
    value(world.git(world.clone, 'rev-parse', 'mine')))

  world.step(() => world.git(world.clone, 'checkout', '-q', 'main'))
  world.check('join-same', 0, /same tree/, () =>
    world.run('join.ts', 'same', 'api', 'join-x'))
}

export function merge(world: World): void {
  joinCases(world)
  landCases(world)
  landedCases(world)
  squashCases(world)
  secondMergeCases(world)
}
