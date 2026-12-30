import { dirname, join } from 'node:path'

const SCRIPTS = dirname(import.meta.dir)

/** Gives the command that starts another script of this folder, for `run`. */
export function sibling(name: string): string[] {
  return [join(SCRIPTS, `${name}.ts`)]
}
