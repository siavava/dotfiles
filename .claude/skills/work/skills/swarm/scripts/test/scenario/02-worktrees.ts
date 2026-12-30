/** The worktrees, the run file, and a repository that asks before a push. */
import { SCRIPTS } from '../helpers.ts'
import { show, type World } from './world.ts'

function worktreeCases(world: World): void {
  const make = (...names: string[]) => () =>
    world.run('worktree.ts', 'make', ...names)

  world.check('slug-guard', 1, /is not a slug/, make('api:../x'))
  world.check(
    'worktrees',
    0,
    /two\/api at .* dirty=0/,
    make('api:one', 'api:two', 'api:three', 'api:twelve', 'api:measure'),
  )
  world.check('worktree-twice', 1, /FAILED one\/api/, make('api:one'))
}

function runFileCases(world: World): void {
  const file = `${world.root}/run.js`
  const make = (...args: string[]) => () => world.run('make-run.ts', ...args)
  const play = (path: string) => () =>
    world.program([`${import.meta.dir}/play-template.ts`, path])

  world.check('run-waits', 2, /A2 waits for A1/, make(file, 'A2'))
  world.check(
    'run-gate',
    2,
    /A4 is not stacked on one/,
    make('--stacked', file, 'A4'),
  )
  world.check('run-twice', 2, /two times/, make(file, 'A1', 'A1:light'))
  world.check(
    'run-no-brief',
    2,
    /no brief with the findings/,
    make(file, 'A3:close'),
  )
  world.check(
    'run-solo-close',
    2,
    /only the stage build/,
    make(file, 'P1:close'),
  )
  world.check(
    'run-too-many',
    2,
    /2 slots are free/,
    make('--slots', '3', file, 'A1'),
  )
  world.check(
    'run-file',
    0,
    /run.js: A3 A1, 2 slots/,
    make('--no-brief', file, 'A3:close', 'A1:light'),
  )
  world.check(
    'run-plays',
    0,
    /template: pass/,
    play(file),
  )
  world.check(
    'template-plays',
    0,
    /template: pass/,
    play(`${SCRIPTS}/run-template.js`),
  )
}

function launchCases(world: World): void {
  const file = `${world.root}/run.js`

  world.check('launched-task-id', 2, /starts with wf_/, () =>
    world.run('plan.ts', 'launched', 'w1abc', file))
  world.check('launched', 0, /wf_one: A3 A1, 2 slots/, () =>
    world.run('plan.ts', 'launched', 'wf_one', file))
  world.check('open', 0, /api\/one \(A1\): src\/one/, () =>
    world.run('plan.ts', 'open'))
  world.check('launched-twice', 2, /was launched/, () =>
    world.run('make-run.ts', file, 'A1'))
}

/** The closer does not push without the words of the user. */
function pushCases(world: World): void {
  const file = `${world.root}/two.js`

  world.step(() => world.configure('repos.api.push', 'ask'))
  world.check('push-asks', 0, /no push without the word/, () =>
    world.run('make-run.ts', file, 'A12'))
  world.check('push-word', 0, /A12, 1 slots/, () =>
    world.run('make-run.ts', '--word', 'push it', file, 'A12'))
  world.check(
    'push-logged',
    0,
    /push allowed for A12. The user: "push it"/,
    () => show(`${world.notes}/OPERATOR.md`),
  )
  world.step(() => world.configure('repos.api.push', 'yes'))
}

export function worktreesAndRuns(world: World): void {
  worktreeCases(world)
  runFileCases(world)
  launchCases(world)
  pushCases(world)
}
