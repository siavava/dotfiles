/**
 * Refusals when a part of the work is broken. Each group has a world of its
 * own. Some use a copy of the scripts in which a stand-in replaces one script,
 * because `sibling` starts the script of its own folder.
 */
import { afterAll, describe } from 'bun:test'
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

import { BUN_LINE, makeFolder, removeFolder } from '@skills/common/testing'

import { SCRIPTS } from '#sibling'

import { SHAPE, World, type Result } from './world.ts'

/** A copy of the scripts, below a temporary folder. */
interface Copy {
  /** The folder to remove after the tests. */
  root: string
  scripts: string
}

/**
 * Copies the scripts without the tests, and the common package. They keep their
 * places to each other, because the scripts find the package by `extends` of
 * their `tsconfig.json`.
 */
function copyScripts(): Copy {
  const root = makeFolder()
  const settings = JSON.parse(readFileSync(`${SCRIPTS}/tsconfig.json`, 'utf8'))
  const common = dirname(resolve(SCRIPTS, settings.extends))
  const skills = resolve(common, '../..')
  const scripts = join(root, relative(skills, SCRIPTS))

  for (const name of readdirSync(SCRIPTS)) {
    if (/\.(ts|js|json)$/.test(name) || name === 'src') {
      cpSync(join(SCRIPTS, name), join(scripts, name), { recursive: true })
    }
  }

  for (const name of ['tsconfig.json', 'src']) {
    const place = join(root, relative(skills, common), name)
    cpSync(join(common, name), place, { recursive: true })
  }

  return { root, scripts }
}

/** Replaces a script of a copy. */
function replaceScript(folder: string, name: string, body: string): void {
  writeFileSync(`${folder}/${name}.ts`, `${BUN_LINE}\n${body}\n`)
  chmodSync(`${folder}/${name}.ts`, 0o755)
}

/** Returns a program that prints a line and ends with a code. */
function answers(text: string, code: number): string {
  return `console.log(${JSON.stringify(text)})\nprocess.exit(${code})`
}

/** Makes the package "one" with a pushed commit and a pull request. */
function openOne(world: World): void {
  world.must([`${SCRIPTS}/worktree.ts`, 'make', 'api:one'])
  world.commit(world.tree('one'), 'src/one/a.txt', 'a', '(feat): add one')
  world.push('one')
  world.goodPr()
}

/** Merges the pull request 1 on the stand-in for GitHub. */
function mergeOne(world: World): void {
  world.must([
    world.gh,
    'pr',
    'merge',
    '1',
    '--match-head-commit',
    world.headOf('one'),
    '--subject',
    '(feat): add one (#1)',
    '--body-file',
    `${world.messages}/1.body`,
  ])
}

/** Returns all that `clear` and `squash` can change in a package. */
function stateOf(world: World, slug: string): string {
  const { clone } = world
  const trash = `${world.root}/wt/.trash`

  return JSON.stringify({
    tree: existsSync(`${world.tree(slug)}/.git`),
    head: world.git(world.tree(slug), 'rev-parse', 'HEAD'),
    status: world.git(world.tree(slug), 'status', '--porcelain', '--ignored'),
    refs: world.git(clone, 'for-each-ref', 'refs/heads', 'refs/keep'),
    trash: existsSync(trash) ? readdirSync(trash) : [],
  })
}

/** Runs a command and fails when it changes a package. */
function unchanged(
  world: World,
  slug: string,
  command: () => Result,
): () => Result {
  return () => {
    const before = stateOf(world, slug)
    const result = command()
    const after = stateOf(world, slug)

    if (after !== before) {
      throw new Error(`${result.output}\nbefore: ${before}\nafter: ${after}`)
    }

    return result
  }
}

/**
 * Answers of `agents.ts on` that do not say that no agent works in a slug. A
 * script that does not load ends with 1, as each other error in it does.
 */
function unknownAnswers(slug: string): [string, string][] {
  return [
    ['does not load', 'import "./src/no-such-file.ts"'],
    ['names another slug', answers(`no agent works in ${slug}-b`, 1)],
    ['has a line more', answers(`a fault\nno agent works in ${slug}`, 1)],
    ['ends with 0 and that text', answers(`no agent works in ${slug}`, 0)],
    ['ends with 2 and that text', answers(`no agent works in ${slug}`, 2)],
  ]
}

/** An answer that is not certain never permits a removal or a move of HEAD. */
function brokenAgents(): void {
  const { root, scripts } = copyScripts()
  const world = new World(scripts)
  const clear = () =>
    world.run(
      'worktree.ts',
      'clear',
      'api',
      'one',
      '1',
      world.headOf('one'),
    )
  const squash = () =>
    world.run(
      'join.ts',
      'squash',
      'api',
      'five',
      world.headOf('one'),
      world.git(world.clone, 'rev-parse', 'origin/main'),
    )

  afterAll(() => {
    world.remove()
    removeFolder(root)
  })

  world.step(() => {
    openOne(world)
    world.must([`${SCRIPTS}/worktree.ts`, 'make', 'api:five:one'])
    world.commit(world.tree('five'), 'src/five.txt', '5', '(feat): add five')
    mergeOne(world)
    world.git(world.clone, 'fetch', '-q', 'origin')
  })

  for (const [name, body] of unknownAnswers('one')) {
    world.step(() => replaceScript(scripts, 'agents', body))
    world.check(
      `clear keeps the package when agents.ts ${name}`,
      1,
      /^KEPT one: an agent works there, or the agents are not known$/,
      unchanged(world, 'one', clear),
    )
  }

  for (const [name, body] of unknownAnswers('five')) {
    world.step(() => replaceScript(scripts, 'agents', body))
    world.check(
      `squash does not move HEAD when agents.ts ${name}`,
      1,
      /^STOP: an agent works in five, or the agents are not known$/,
      unchanged(world, 'five', squash),
    )
  }

  world.step(() => replaceScript(scripts, 'agents', 'process.exit(1)'))
  world.check(
    'land notes the package for later when agents.ts is broken',
    0,
    /^KEPT one: an agent works there, or the agents are not known$/,
    () => {
      const head = world.headOf('one')
      const result = world.run(
        'land.ts',
        '--after',
        'api',
        '1',
        'one',
        head,
        'note',
      )
      const list = readFileSync(`${world.notes}/state/later.txt`, 'utf8')

      if (list !== `api one 1 ${head}\n` || !existsSync(world.tree('one'))) {
        throw new Error(`${result.output}\nlater.txt: ${list}`)
      }

      return result
    },
  )
  world.check(
    'later keeps the package when agents.ts is broken',
    0,
    /^still there: api one$/,
    unchanged(world, 'one', () => world.run('worktree.ts', 'later')),
  )

  // The same calls go on with the one good answer, so only it held them.
  world.step(() =>
    replaceScript(scripts, 'agents', answers('no agent works in five', 1)))
  world.check('squash goes on with the good answer', 0, /^joined at/, squash)
  world.step(() =>
    replaceScript(scripts, 'agents', answers('no agent works in one', 1)))
  world.check(
    'clear goes on with the good answer',
    0,
    /^removed the branch one$/,
    clear,
  )
}

/** The refusals of `clear` when git or a move fails. */
function failedClear(): void {
  const world = new World()
  const clear = unchangedClear(world)
  const lock = `${world.clone}/.git/refs/keep/one.lock`
  const trash = `${world.root}/wt/.trash`
  let index = ''

  afterAll(() => world.remove())

  world.step(() => {
    openOne(world)
    index = world.git(
      world.tree('one'),
      'rev-parse',
      '--path-format=absolute',
      '--git-path',
      'index',
    )
  })
  world.check(
    'clear stops when git status fails',
    1,
    /^KEPT one: git status failed$/,
    clear(() => {
      const good = readFileSync(index)
      writeFileSync(index, 'no index')
      return () => writeFileSync(index, good)
    }),
  )
  world.check(
    'clear stops when no ref was written',
    1,
    /^KEPT one: no ref was written$/,
    clear(() => {
      mkdirSync(`${world.clone}/.git/refs/keep`, { recursive: true })
      writeFileSync(lock, '')
      return () => rmSync(lock)
    }),
  )
  world.check(
    'clear stops when the move fails',
    1,
    /^KEPT one: the move failed$/,
    () => {
      // A file in the place of the trash folder.
      writeFileSync(trash, '')
      const result = world.run(
        'worktree.ts',
        'clear',
        'api',
        'one',
        '1',
        world.headOf('one'),
      )
      rmSync(trash)
      world.git(world.tree('one'), 'rev-parse', 'refs/heads/one')
      return result
    },
  )
}

/**
 * Returns a function that runs `clear` between a fault and its repair, and
 * fails when the package changed.
 */
function unchangedClear(world: World) {
  return (breakIt: () => () => void) =>
    unchanged(world, 'one', () => {
      const head = world.headOf('one')
      const repair = breakIt()

      try {
        return world.run('worktree.ts', 'clear', 'api', 'one', '1', head)
      } finally {
        repair()
      }
    })
}

/** The merge check with broken agents, and `land.ts` with a broken check. */
function failedLand(): void {
  const { root, scripts } = copyScripts()
  const world = new World(scripts)
  const land = (...options: string[]) =>
    world.run(
      'land.ts',
      ...options,
      'api',
      '1',
      'one',
      world.headOf('one'),
      'note',
    )

  afterAll(() => {
    world.remove()
    removeFolder(root)
  })

  /** Lands the pull request and fails when a merge was asked. */
  const noMerge = unchanged(world, 'one', () => {
    writeFileSync(`${world.root}/gh/calls`, '')
    const result = land()
    const calls = readFileSync(`${world.root}/gh/calls`, 'utf8')

    if (calls.includes('pr merge')) {
      throw new Error(`${result.output}\n${calls}`)
    }

    return result
  })
  const factsWith = (line: string) =>
    replaceScript(
      scripts,
      'pr',
      answers(`== api#1 one head=${world.headOf('one')}${line}`, 0),
    )

  world.step(() => {
    openOne(world)
    replaceScript(scripts, 'agents', 'import "./src/no-such-file.ts"')
  })
  world.check(
    'facts gives a fault when agents.ts is broken',
    1,
    /^!! the agents are not known: ./,
    () => world.facts(),
  )

  world.step(() => factsWith(''))
  world.check(
    'land stops when the merge check gave no subject',
    1,
    /^api#1 STOP: the merge check gave no subject$/,
    noMerge,
  )
  world.step(() => factsWith('\nsubject: '))
  world.check(
    'land stops when the subject is empty',
    1,
    /^api#1 STOP: the merge check gave no subject$/,
    noMerge,
  )
  world.step(() => replaceScript(scripts, 'pr', 'process.exit(1)'))
  world.check(
    'land stops when pr.ts is broken',
    1,
    /^api#1 STOP: the merge check did not pass$/,
    noMerge,
  )

  world.step(() => {
    mergeOne(world)
    world.commit(world.tree('one'), 'src/one/b.txt', 'b', '(feat): add b')
  })
  world.check(
    'land --after stops when another head merged',
    1,
    /^api#1 STOP: it merged at \w{40}, and you read \w{40}$/,
    unchanged(world, 'one', () => land('--after')),
  )
}

/** The branch of a package that has no worktree of its own. */
function sharedBranch(): void {
  const world = new World()

  afterAll(() => world.remove())

  world.step(() => {
    world.git(world.clone, 'checkout', '-q', '-b', 'loose')
    world.pr(3, 'loose', '(feat): add it', SHAPE)
  })
  world.check(
    'clear keeps a branch that another worktree has',
    0,
    /^the branch loose stays: another worktree has it$/,
    () => {
      const head = world.git(world.clone, 'rev-parse', 'HEAD')
      const result = world.run(
        'worktree.ts',
        'clear',
        'api',
        'loose',
        '3',
        head,
      )
      world.git(world.clone, 'rev-parse', '--verify', 'refs/heads/loose')
      return result
    },
  )
}

export function more(): void {
  describe('an answer of agents.ts that is not certain', brokenAgents)
  describe('a clear that fails', failedClear)
  describe('a landing that fails', failedLand)
  describe('a branch in another worktree', sharedBranch)
}
