/** The paths that the configuration can name. */
import { expandUser, withoutEndSlashes } from '@skills/common/files'
import { fail } from '@skills/common/output'

/** Returns an absolute path, or stops when a script must not use it. */
export function safePath(name: string, value: unknown): string {
  if (typeof value !== 'string') {
    fail(`"${name}" is not a text`)
  }

  const path = withoutEndSlashes(expandUser(value))

  if (!path.startsWith('/') || path.split('/').length < 3) {
    fail(`"${name}" is not an absolute path below a folder`)
  }

  if (path.split('/').includes('..')) {
    fail(`"${name}" holds ".."`)
  }

  return path
}
