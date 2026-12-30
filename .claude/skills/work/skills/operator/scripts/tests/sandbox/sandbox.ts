/** A throwaway folder in which a test runs the scripts of the operator. */
import { expect } from 'bun:test'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import {
  changedFiles,
  filesBelow,
  gitEnv,
  installGh,
  makeFolder,
  mustRun,
  putAnswers,
  putFile,
  putProgram,
  removeFolder,
  runProgram,
  signedGit,
  type Answers,
  type Ended,
  type FileTexts,
} from '@skills/common/testing'

import {
  markTime,
  minutesBetween,
  readable,
  secondsFrom,
} from './text.ts'

const SCRIPTS = join(import.meta.dir, '../..')

const AGE = /-?\d+s$/gm

export interface Outcome extends Ended {
  /** The text of each file below the case folder, without .git. */
  files: FileTexts
}

export interface CommandOptions {
  args?: string[]
  env?: Record<string, string>
  input?: string | Buffer
  /** The working folder, from the case folder. */
  cwd?: string
}

/** A temporary folder with its own git configuration and a stand-in gh. */
export class Sandbox {
  readonly root = makeFolder()
  /** The folder in which a script runs. */
  readonly case = join(this.root, 'case')
  private readonly bin = join(this.root, 'bin')
  private readonly clock = Date.UTC(2026, 0, 5) / 1000

  constructor() {
    mkdirSync(join(this.root, 'home'))
    mkdirSync(this.case)
    installGh(this.bin, 'answers')
    signedGit(this.root)
  }

  /** Adds a program to the start of PATH, from the text of a sh script. */
  program(name: string, text: string): void {
    putProgram(join(this.bin, name), `#!/bin/sh\n${text}\n`)
  }

  env(more: Record<string, string> = {}): Record<string, string> {
    return {
      PATH: `${this.bin}:${process.env.PATH}`,
      HOME: join(this.root, 'home'),
      TMPDIR: this.root,
      FAKE_GH: join(this.case, 'gh'),
      ...gitEnv(this.root),
      GIT_AUTHOR_DATE: `${this.clock} +0000`,
      GIT_COMMITTER_DATE: `${this.clock} +0000`,
      POLL_SECONDS: '0',
      SETTLE_SECONDS: '0',
      ...more,
    }
  }

  /** Writes a file below the case folder. */
  write(path: string, text: string | Buffer): void {
    putFile(join(this.case, path), text)
  }

  answers(answers: Answers): void {
    putAnswers(join(this.case, 'gh'), answers)
  }

  /** Runs git in a folder below the case folder, and must succeed. */
  git(folder: string, ...args: string[]): string {
    return mustRun(['git', ...args], this.env(), join(this.case, folder))
  }

  /** Makes a bare origin and a clone with one commit on main. */
  clone(path: string): void {
    const origin = join(this.case, `${path}.origin`)
    mkdirSync(join(this.case, path), { recursive: true })
    this.git('.', 'init', '-q', '--bare', origin)
    this.git(path, 'init', '-q')
    this.git(path, 'remote', 'add', 'origin', origin)
    this.write(`${path}/README.md`, 'start\n')
    this.commit(path, '(docs): start')
    this.git(path, 'push', '-q', 'origin', 'main')
    this.git(path, 'remote', 'set-head', 'origin', 'main')
  }

  /** Commits all files. An evilalt commit has no signature. */
  commit(path: string, message: string, ...options: string[]): void {
    this.git(path, 'add', '-A')
    this.git(path, ...options, 'commit', '-q', '--allow-empty', '-m', message)
  }

  /** Starts a new case with an empty folder. */
  reset(): void {
    for (const name of ['case', 'home']) {
      rmSync(join(this.root, name), { recursive: true, force: true })
      mkdirSync(join(this.root, name))
    }

    this.write('gh/calls', '')
  }

  private run(script: string, options: CommandOptions = {}): Outcome {
    const ended = runProgram(
      [join(SCRIPTS, script), ...options.args ?? []],
      this.env(options.env),
      join(this.case, options.cwd ?? '.'),
      { input: options.input, encoding: 'latin1' },
    )

    return { ...ended, files: this.files() }
  }

  /**
   * Runs a script and compares its outcome with the stored one, which has only
   * the files that the script changed. `mark` replaces a part of a text that
   * changes between runs.
   */
  check(
    script: string,
    options: CommandOptions = {},
    mark: (text: string) => string = text => text,
  ): Outcome {
    const before = this.files()
    const start = Date.now()
    const outcome = this.run(script, options)
    const minutes = minutesBetween(start, Date.now())

    const text = (raw: string) => {
      const marked = mark(raw).replaceAll(this.root, '<root>')

      return readable(minutes.reduce(markTime, marked))
    }

    expect({
      code: outcome.code,
      stdout: text(outcome.stdout),
      stderr: text(outcome.stderr),
      files: this.changes(before, outcome.files, text),
    }).toMatchSnapshot()

    return outcome
  }

  /**
   * As `check`, for an output with ages. Each age in the output must be the
   * time from its stamp to the run of the script, in whole seconds.
   */
  checkAges(
    script: string,
    options: CommandOptions,
    stamps: string[],
  ): Outcome {
    const start = Date.now()
    const outcome = this.check(script, options, text => {
      return text.replace(AGE, '<age>')
    })
    const end = Date.now()

    const ages = outcome.stdout.match(AGE) ?? []
    expect(ages.length).toBe(stamps.length)

    for (const [index, stamp] of stamps.entries()) {
      const age = Number.parseInt(ages[index] ?? '')
      expect(age).toBeGreaterThanOrEqual(secondsFrom(stamp, start))
      expect(age).toBeLessThanOrEqual(secondsFrom(stamp, end))
    }

    return outcome
  }

  /** Returns the files of the case, with one character for each byte. */
  private files(): FileTexts {
    const files = Object.entries(filesBelow(this.case, 'latin1'))

    return Object.fromEntries(files.filter(
      ([name]) => !/(^|\/)(\.git|[^/]*\.origin)\//.test(name),
    ))
  }

  /**
   * Returns the files that a script changed. The counters of the stand-in gh
   * are not here, because gh/calls has each call.
   */
  private changes(
    before: FileTexts,
    after: FileTexts,
    text: (raw: string) => string,
  ): Record<string, string | null> {
    const changed = Object.entries(changedFiles(before, after))

    return Object.fromEntries(changed
      .filter(([name]) => !name.startsWith('gh/used-'))
      .sort()
      .map(([name, now]) => [name, now === null ? null : text(now)]))
  }

  remove(): void {
    removeFolder(this.root)
  }
}
