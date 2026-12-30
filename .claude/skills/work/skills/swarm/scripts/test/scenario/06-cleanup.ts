/** The cleanup, the trash, the audit, the gates and a lost state. */
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'

import {
  ended,
  exists,
  SHAPE,
  touch,
  value,
  type World,
} from './world.ts'

/** Returns the one folder of the trash that a prefix names. */
function trashOf(world: World, prefix: string): string {
  const trash = `${world.root}/wt/.trash`
  const names = readdirSync(trash).filter(name => name.startsWith(prefix))

  if (names.length !== 1) {
    throw new Error(`${names.length} folders ${prefix}* in the trash`)
  }

  return `${trash}/${names[0]}`
}

/**
 * An agent still works in "twelve", so its worktree stays until it ends. The
 * first call stopped after the merge, and `--after` does the rest one time.
 * Returns the merged head, which exists after the first step.
 */
function afterCases(world: World): () => string {
  let head = ''
  const land = (...options: string[]) => () =>
    world.run('land.ts', ...options, 'api', '12', 'twelve', head, 'note')

  world.step(() => {
    world.pr(12, 'twelve', '(feat): add twelve', `${SHAPE}\n\nHolds A3 also.`)
    head = world.headOf('twelve')
    world.must([
      world.gh,
      'pr',
      'merge',
      '12',
      '--match-head-commit',
      head,
      '--subject',
      '(feat): add twelve (#12)',
      '--body-file',
      `${world.messages}/12.body`,
    ])
  })
  world.check('land-again', 1, /state MERGED/, land())
  world.check('land-after', 0, /merged as/, land('--after'))
  world.check(
    'land-after-twice',
    0,
    /already has the merge/,
    land('--after'),
  )
  world.check('worktree-stays', 0, /(?:)/, () =>
    exists(`${world.tree('twelve')}/.git`))
  world.check('audit', 1, /A3: named in the merged api#12/, () =>
    world.run('plan.ts', 'audit'))

  return () => head
}

/** Each kind of unknown work keeps the worktree of "twelve". */
function laterCases(world: World, head: () => string): void {
  const tree = world.tree('twelve')
  const later = (name: string, pattern: RegExp) =>
    world.check(name, 0, pattern, () => world.run('worktree.ts', 'later'))

  later('later-waits', /an agent works there/)

  world.step(() => {
    world.journal('wf_two', ended('c'))
    touch(`${tree}/left.txt`)
  })
  later('later-dirty', /files are not committed/)

  world.step(() => {
    rmSync(`${tree}/left.txt`)
    writeFileSync(`${tree}/notes.local`, 'mine\n')
  })
  later('later-ignored', /git ignores notes.local/)

  world.step(() => {
    rmSync(`${tree}/notes.local`)
    mkdirSync(`${world.root}/wt/twelve/shots`)
  })
  later('later-shots', /also holds: shots/)

  world.step(() => {
    rmdirSync(`${world.root}/wt/twelve/shots`)
    world.commit(
      tree,
      'src/twelve/late.txt',
      'b',
      '(fix): a commit that is not merged',
    )
  })
  later('later-unmerged', /holds a commit that is not in/)

  world.step(() => world.git(tree, 'checkout', '-q', '--detach', head()))
  later('later-detached', /not on the branch/)

  world.step(() => {
    world.git(tree, 'checkout', '-q', 'twelve')
    world.git(tree, 'reset', '-q', '--hard', head())
    mkdirSync(`${tree}/target`)
    writeFileSync(`${tree}/target/out`, 'big\n')
  })
  later('later-clears', /cleared api twelve/)

  world.check('later-empty', 1, /(?:)/, () => {
    const list = `${world.notes}/state/later.txt`
    const hasRows = existsSync(list) && statSync(list).size > 0
    return { code: hasRows ? 0 : 1, output: '' }
  })
}

/** The build output goes first, and the rest stays for one day. */
function trashCases(world: World, head: () => string): void {
  world.step(() =>
    world.git(world.clone, 'branch', 'loose', world.headOf('five')))
  world.check('loose-branch', 1, /holds a commit that is not in/, () =>
    world.run('worktree.ts', 'clear', 'api', 'loose', '1', head()))

  world.check('trash-build', 1, /(?:)/, () =>
    exists(`${trashOf(world, 'twelve-12-')}/build`))
  world.check('trash-stays', 0, /(?:)/, () =>
    exists(`${trashOf(world, 'twelve-12-')}/worktree`))

  world.step(() => mkdirSync(`${world.root}/wt/.trash/foreign`))
  world.check('trash-empty', 0, /trash: 0 folders kept/, () =>
    world.run('worktree.ts', 'trash', '0'))
  world.check('trash-foreign', 0, /^foreign$/, () =>
    value(readdirSync(`${world.root}/wt/.trash`).join('\n')))
  world.check('join-clear', 0, /removed the branch join-x/, () =>
    world.run(
      'worktree.ts',
      'clear',
      'api',
      'join-x',
      'join',
      world.headOf('join-x'),
    ))
}

/** The words of the user open a gate. */
function gateCases(world: World): void {
  world.check('gate-waits', 0, /near .*A4 .*USER:flip/, () =>
    world.run('plan.ts', 'next'))
  world.check('gate-answer', 0, /(?:)/, () =>
    world.run('plan.ts', 'answer', 'USER:flip', 'yes, flip it'))
  world.check('gate-open', 0, /READY A4/, () => world.run('plan.ts', 'next'))
}

/** A lost state stops each command until the ledger gives it back. */
function lostStateCases(world: World): void {
  const state = `${world.notes}/state/state.json`

  world.step(() => {
    copyFileSync(state, `${world.root}/state.json`)
    rmSync(state)
  })
  world.check(
    'lost-state',
    2,
    /is lost, and the ledger holds merges/,
    () => world.run('plan.ts', 'next'),
  )
  world.check('lost-state-run', 2, /is lost/, () =>
    world.run('make-run.ts', `${world.root}/two.js`, 'A4'))
  world.check('restore', 0, /A1 A12 A2 P1 USER:flip/, () =>
    world.run('plan.ts', 'restore'))
  world.check('restored', 0, /READY A4/, () => world.run('plan.ts', 'next'))
  world.check('restore-twice', 2, /Nothing was changed/, () =>
    world.run('plan.ts', 'restore'))
}

export function cleanup(world: World): void {
  const head = afterCases(world)
  laterCases(world, head)
  trashCases(world, head)
  gateCases(world)
  lostStateCases(world)
}
