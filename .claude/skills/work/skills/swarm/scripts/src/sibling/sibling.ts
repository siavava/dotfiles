import { join } from 'node:path'

/** The folder with the scripts. */
export const SCRIPTS = join(import.meta.dir, '../..')

/** Gives the command that starts another script of that folder, for `run`. */
export function sibling(name: string): string[] {
  return [join(SCRIPTS, `${name}.ts`)]
}
