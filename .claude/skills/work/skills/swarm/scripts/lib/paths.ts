/** The paths of the configuration: `~`, symbolic links, and safe places. */
import { lstatSync, readlinkSync } from 'node:fs'
import { userInfo } from 'node:os'
import { posix } from 'node:path'

import { fail } from './stop.ts'

/** The links to follow in one path before it counts as a circle. */
const LINK_LIMIT = 64

/** Removes each slash at the end of a text. */
function withoutEndSlashes(path: string): string {
  return path.replace(/\/+$/, '')
}

/** Returns the home folder of this user. */
export function homeFolder(): string {
  return expandUser('~')
}

/**
 * Replaces `~` or the name of this user after `~` at the start of a path. The
 * home of another user is not known, so that path stays as it is.
 */
export function expandUser(path: string): string {
  const [first = ''] = path.split('/', 1)
  let home: string

  if (first === '~') {
    home = process.env.HOME ?? userInfo().homedir
  } else if (first === `~${userInfo().username}`) {
    home = userInfo().homedir
  } else {
    return path
  }

  return withoutEndSlashes(home) + path.slice(first.length) || '/'
}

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

/** Returns the target of a symbolic link, or null for all other paths. */
function linkTarget(path: string): string | null {
  try {
    return lstatSync(path).isSymbolicLink() ? readlinkSync(path) : null
  } catch {
    return null
  }
}

/**
 * Returns a path with its symbolic links resolved. A part that does not exist
 * stays as it is, which `realpathSync` does not permit.
 */
export function realPath(path: string): string {
  const waiting = posix.resolve(path).split('/').filter(Boolean).reverse()
  let links = 0
  let real = ''

  while (waiting.length > 0) {
    const part = waiting.pop()!

    if (part === '..') {
      real = real.slice(0, real.lastIndexOf('/'))
      continue
    }

    const next = `${real}/${part}`
    const target = links < LINK_LIMIT ? linkTarget(next) : null

    if (target === null) {
      real = next
      continue
    }

    links++
    real = target.startsWith('/') ? '' : real
    waiting.push(...target.split('/').filter(item => item && item !== '.').reverse())
  }

  return real || '/'
}

/** Tells if a folder is another one or contains it. */
export function holds(parent: string, child: string): boolean {
  const outer = realPath(parent).toLowerCase()
  const inner = realPath(child).toLowerCase()
  return inner === outer || inner.startsWith(`${withoutEndSlashes(outer)}/`)
}
