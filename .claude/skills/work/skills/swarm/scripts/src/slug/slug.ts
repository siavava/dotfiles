/** The form of a slug. */
import { Stop } from '@skills/common/output'

/** Tells if a text can be a slug. */
export function isSlug(text: string): boolean {
  return /^[A-Za-z0-9_][A-Za-z0-9._-]*$/.test(text)
}

/**
 * Stops with exit code 2 when a text is not a slug. A slug is a part of a path
 * that a script moves, so its form is strict.
 */
export function checkSlug(text: string): void {
  if (!isSlug(text)) {
    throw new Stop(2, `STOP: '${text}' is not a slug`)
  }
}
