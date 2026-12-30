/** `join.ts prove`: the combined tree of two branches or more. */
import {
  appendFileSync,
  closeSync,
  existsSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'

import { isFolder } from './files.ts'
import { gitText, isAncestor } from './git.ts'
import { requireClean, stop, take, type Join } from './join-merge.ts'
import { headsIn, joinFile, openJoin, proofText, type Head } from './join-proof.ts'
import { terminal } from './output.ts'
import { run, type RunOptions, type RunResult } from './run.ts'
import { Stop } from './stop.ts'
import { tailLines } from './text.ts'
import { makeAll } from './worktree-make.ts'
import { requireInteger } from './worktree-number.ts'

/** Minutes that the command can take when PROVE_MINUTES is not set. */
const PROVE_MINUTES = 60

/** Seconds between the request to end and the kill of the command. */
const KILL_AFTER = 30

/** The lines of the log that a failure shows. */
const LOG_LINES = 15

/** The branches of a call, and the command after `--`. */
export interface ProveCall {
  names: string[]
  command: string[]
}

/** Splits the arguments at the first `--`. */
export function splitCall(args: readonly string[]): ProveCall {
  const end = args.indexOf('--')

  return end === -1
    ? { names: [...args], command: [] }
    : { names: args.slice(0, end), command: args.slice(end + 1) }
}

/** Stops when a folder does not exist. */
export function requireFolder(path: string): void {
  if (!isFolder(path)) {
    throw new Stop(1, `cd: ${path}: No such file or directory`, 'stderr')
  }
}

/** Makes the worktree of the join and an empty list of what it holds. */
async function makeTree({ config, repo, slug }: Join, held: string): Promise<void> {
  if (await makeAll(config, [`${repo.name}:${slug}`]) !== 0) {
    throw new Stop(1)
  }

  writeFileSync(held, '')
}

/** The join must hold the branches of this call and no other commits. */
async function checkHeld(
  { tree }: Join,
  held: string,
  names: readonly string[],
): Promise<void> {
  if (!existsSync(held)) {
    stop(`no list of what ${tree} holds. Take a new join name`)
  }

  await requireClean(tree, `files are not committed in ${tree}`)

  for (const { name, commit } of headsIn(readFileSync(held, 'utf8'))) {
    if (!names.includes(name)) {
      stop(`the join also holds ${name}. Take a new join name`)
    }

    if (!await isAncestor(tree, commit, `origin/${name}`)) {
      stop(`${name} no longer holds ${commit.slice(0, 8)}. Take a new join name`)
    }
  }
}

/** Merges each branch in turn, and notes it before its merge. */
async function takeBranches(
  join: Join,
  held: string,
  names: readonly string[],
): Promise<Head[]> {
  const heads: Head[] = []

  for (const name of names) {
    const commit = await gitText(
      join.tree,
      'rev-parse',
      '--verify',
      '-q',
      `origin/${name}`,
    )

    if (commit === '') {
      stop(`no branch origin/${name}`)
    }

    heads.push({ name, commit })
    appendFileSync(held, `${name} ${commit}\n`)
    await take(join, name, commit)
    terminal.say(`holds ${name} ${commit.slice(0, 8)}`)
  }

  return heads
}

/** Returns the limit of time for the command, in seconds. 0 means no limit. */
export function proveSeconds(text = process.env.PROVE_MINUTES): number {
  const minutes = requireInteger(text || String(PROVE_MINUTES), 'minutes')

  if (minutes < 0) {
    throw new Stop(1, `${text}: not a number of minutes`, 'stderr')
  }

  return minutes * 60
}

/** Returns the line of the log for a command that did not start. */
function startFault(program: string, error: string): string {
  const reason = error.includes('EACCES')
    ? 'Permission denied'
    : 'No such file or directory'
  return `timeout: exec(${program}): ${reason}\n`
}

/**
 * Runs a program. A script with no `#!` line runs with /bin/sh, as in a shell.
 */
async function runProgram(
  command: readonly string[],
  options: RunOptions,
): Promise<RunResult> {
  try {
    return await run(command, options)
  } catch (error) {
    const [program = '', ...args] = command
    const path = Bun.which(program, { cwd: options.cwd })

    if ((error as NodeJS.ErrnoException).code !== 'ENOEXEC' || path === null) {
      throw error
    }

    return run(['/bin/sh', path, ...args], options)
  }
}

/** Runs the command in the worktree. All that it prints goes to the log. */
async function runCommand(
  { config, tree }: Join,
  command: readonly string[],
  log: string,
): Promise<number> {
  const seconds = proveSeconds()
  const file = openSync(log, 'w')

  try {
    const { code, stderr } = await runProgram(command, {
      cwd: tree,
      env: {
        HOLD_RE: config.hold_re,
        OLDPWD: process.cwd(),
        PWD: tree,
      },
      seconds,
      killAfter: KILL_AFTER,
      stdout: file,
      stderr: file,
    })

    if (stderr !== '') {
      appendFileSync(log, startFault(command[0] ?? '', stderr))
    }

    return code
  } finally {
    closeSync(file)
  }
}

/** Runs the command and writes the proof, or stops. */
async function proveTree(
  join: Join,
  base: string,
  heads: readonly Head[],
  command: readonly string[],
): Promise<void> {
  const { tree, repo } = join
  const log = joinFile(join, 'log')
  const record = joinFile(join, 'proof')
  rmSync(record, { force: true })

  if (await runCommand(join, command, log) !== 0) {
    terminal.say(`FAILED on the combined tree: ${command.join(' ')}`)
    terminal.write(tailLines(readFileSync(log, 'utf8'), LOG_LINES))
    throw new Stop(1)
  }

  // The command can change files, and then it did not test the commit.
  await requireClean(tree, 'the command changed files')
  const tested = await gitText(tree, 'rev-parse', 'HEAD^{tree}')
  writeFileSync(record, proofText({ tree: tested, base, heads, command }))
  terminal.say(`PROVEN tree ${tested.slice(0, 8)} on ${repo.base} `
    + `${base.slice(0, 8)}, record ${record}`)
}

/**
 * Merges the base branch and then the branches on origin, in the order given,
 * in a worktree of its own, and runs the command on the combined tree.
 */
export async function prove(join: Join, args: readonly string[]): Promise<number> {
  const { repo, tree } = join
  const { names, command } = splitCall(args)
  const held = joinFile(join, 'held')
  const base = await openJoin(join)

  if (names.length < 2) {
    stop('give two branches or more')
  }

  if (!existsSync(`${tree}/.git`)) {
    await makeTree(join, held)
  }

  requireFolder(tree)
  await checkHeld(join, held, names)
  await take(join, repo.base, base)
  const heads = await takeBranches(join, held, names)

  if (command.length === 0) {
    terminal.say('the text merges. This is not a proof: give the command after --')
    return 0
  }

  await proveTree(join, base, heads, command)
  return 0
}
