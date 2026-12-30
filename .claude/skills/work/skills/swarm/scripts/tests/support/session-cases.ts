/** Runs a script on a session and compares the result with its record. */
import { expect, test } from 'bun:test'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import type { Ended } from '@skills/common/testing'

import { fillTemplate, TEMPLATE } from '#make-run'
import { SCRIPTS } from '#sibling'

import {
  asLines,
  changesAsLines,
  changesOf,
  Expected,
  markPaths,
  type FileTexts,
} from './expected.ts'
import type { Session } from './session.ts'

/** What a check can set. */
export interface CheckOptions {
  env?: Record<string, string | undefined>
  /**
   * What the record holds of stderr: all of it, its last line, or only that it
   * has a text. An error that no code expects prints a stack, which is not
   * equal for each version of bun.
   */
  stderr?: 'all' | 'last line' | 'free'
}

/** The caller's session must not change a result. */
const NO_SESSION = {
  CLAUDE_CONFIG_DIR: undefined,
  CLAUDE_CODE_SESSION_ID: undefined,
}

const BLOCK = /(?<=\/\/ CONFIG:BEGIN\n)const CONFIG = ([\s\S]*?)\n(?=\/\/ CONFIG:END)/

/** Returns each file below a folder with its full text. */
function textsBelow(folder: string): FileTexts {
  const names = (readdirSync(folder, { recursive: true }) as string[]).sort()

  return Object.fromEntries(names
    .filter(name => statSync(join(folder, name)).isFile())
    .map(name => [name, readFileSync(join(folder, name), 'utf8')]))
}

/**
 * Leaves only the CONFIG block of a run file. The rest must be the template
 * byte for byte, so the record does not hold a copy of it for each case.
 */
function blockIn(text: string): string {
  const [, block = ''] = BLOCK.exec(text) ?? []
  const template = readFileSync(TEMPLATE, 'utf8')

  expect(block).not.toBe('')
  expect(text).toBe(fillTemplate(template, JSON.parse(block)))
  return block
}

/** Compares each run of one script with `<script>/expected/script.json`. */
export class Recorder {
  private readonly expected: Expected
  private name = ''

  constructor(
    private readonly script: string,
    private readonly session: Session,
  ) {
    this.expected = new Expected(script)
  }

  /** Adds a test. Each run in its body goes to the record of this name. */
  test(name: string, body: () => void): void {
    test(name, () => {
      this.name = name
      body()
    }, 60_000)
  }

  finish(): void {
    this.expected.finish()
  }

  /** Runs the script. The notes and the transcripts stay as they were. */
  run(args: string[], options: CheckOptions = {}): Ended {
    const { notes, root, runs } = this.session
    const notesBefore = textsBelow(notes)
    const runsBefore = textsBelow(runs)

    const [now, after] = this.session.runOnCopy(
      [`${SCRIPTS}/${this.script}.ts`, ...args],
      { ...NO_SESSION, ...options.env },
      () => textsBelow(notes),
    )
    const changes = changesOf(notesBefore, after)

    if (changes['run.js']) {
      changes['run.js'] = blockIn(changes['run.js'])
    }

    expect(textsBelow(runs)).toEqual(runsBefore)
    this.expected.check(this.name, {
      args: args.map(text => markPaths(text, root)),
      code: now.code,
      stdout: this.shown(now.stdout),
      stderr: this.errors(now.stderr, options.stderr ?? 'all'),
      files: changesAsLines(changes, root),
    })
    return now
  }

  /** Marks what the clock and the disk change. A wrong time gets no mark. */
  private shown(text: string): string[] {
    const { root } = this.session
    const clock = this.session.stamp(60).slice(11, 16)

    return asLines(markPaths(text, root)
      .replace(/\b[\d.]+ GiB free/g, '<n> GiB free')
      .replace(/\bwait \d+ seconds/g, 'wait <n> seconds')
      .replaceAll(`min | ${clock} `, 'min | <time> ')
      .replace(new RegExp(`^${clock} (?=RUN|SAY|GOT)`, 'gm'), '<time> '))
  }

  private errors(text: string, kind: 'all' | 'last line' | 'free'): string[] | string {
    if (kind === 'free') {
      expect(text).not.toBe('')
      return '<stack>'
    }

    return kind === 'all'
      ? this.shown(text)
      : this.shown(text.trimEnd().split('\n').at(-1)!)
  }
}
