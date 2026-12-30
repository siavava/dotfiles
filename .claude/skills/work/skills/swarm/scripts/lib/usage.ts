/**
 * The usage text of an entry file.
 *
 * THE CONVENTION. Line 1 of an entry file is the shebang and line 2 opens its
 * header doc-comment. Each line of the header starts with ` * `:
 *
 *     #!/usr/bin/env -S bun --no-env-file --config=/dev/null
 *     /**
 *      * usage: pr.ts watch [minutes]
 *      *        pr.ts facts [--local] <repo> <pr> <slug>
 *      *
 *      * watch  Waits until a pull request can go to the merge check.
 *      *\/
 *
 * The first form starts with `usage:`. Each other form has 8 spaces after the
 * star and starts with a small letter. An empty ` *` line ends the usage.
 * `usage()` prints these lines with `# ` before each one. `headerText()` gives
 * the full header.
 */
import { readFileSync } from 'node:fs'

import { Stop } from './stop.ts'

/** Returns the lines of the header doc-comment without their stars. */
export function headerLines(source: string): string[] {
  const lines = source.split('\n')
  const start = lines.indexOf('/**')
  const end = lines.indexOf(' */', start)

  if (start === -1 || end === -1) {
    return []
  }

  return lines.slice(start + 1, end).map(line => line.replace(/^ \* ?/, ''))
}

/** Returns the usage lines of a source text, each with `# ` before it. */
export function usageLines(source: string): string[] {
  const header = headerLines(source)
  const blank = header.indexOf('')
  const top = blank === -1 ? header : header.slice(0, blank)

  return top
    .filter(line => /^(usage:| {7}[a-z])/.test(line))
    .map(line => `# ${line}`)
}

/** Returns the full header of an entry file, with a line end at its end. */
export function headerText(file: string = Bun.main): string {
  return `${headerLines(readFileSync(file, 'utf8')).join('\n')}\n`
}

/** Prints the usage of the entry file on stdout and stops with code 2. */
export function usage(file: string = Bun.main): never {
  throw new Stop(2, usageLines(readFileSync(file, 'utf8')).join('\n'))
}
