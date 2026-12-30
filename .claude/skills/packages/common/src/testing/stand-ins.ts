/** The stand-ins for gh, and other programs that a test writes. */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { putFile } from './folders.ts'
import type { Answers } from './gh-answers.ts'

/** The first line of a script. It reads no `.env` and no `bunfig.toml`. */
export const BUN_LINE = '#!/usr/bin/env -S bun --no-env-file --config=/dev/null'

/** Writes a program with its first line. */
export function putProgram(path: string, text: string): void {
  putFile(path, text, 0o755)
}

/**
 * Puts a stand-in for gh into a folder of PATH. The file runs alone, so the
 * stand-ins import nothing but `node:` modules.
 *
 * - `'answers'` gives prepared answers (`gh-answers.ts`)
 * - `'pulls'` keeps pull requests and merges them (`gh-pulls.ts`)
 *
 * The variable FAKE_GH names the folder with their files.
 */
export function installGh(bin: string, kind: 'answers' | 'pulls'): void {
  const source = join(import.meta.dir, `gh-${kind}.ts`)
  putProgram(`${bin}/gh`, readFileSync(source, 'utf8'))
}

/** Writes the answers of the stand-in `'answers'`. */
export function putAnswers(folder: string, answers: Answers): void {
  writeFileSync(`${folder}/answers.json`, JSON.stringify(answers))
}
