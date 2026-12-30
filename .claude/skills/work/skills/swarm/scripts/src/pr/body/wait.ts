/**
 * The search for a request to wait in the body of a pull request. A request to
 * wait belongs in the first paragraph, so a match there is a stop. A match
 * lower in the body can be normal text, and a person reads it.
 *
 * `hold` is `patternOf(config, 'hold_re')`.
 */
import { firstPart } from '@skills/common/text'

/** The longest text that a result shows. */
const SHOWN = 160

/** A paragraph that holds only spaces or a heading. */
const NO_TEXT = /^\p{White_Space}*(#[^\n]*)?\p{White_Space}*$/u

/** The body of a pull request. GitHub gives null for no body. */
export type Body = string | null | undefined

/** Removes * _ ` and carriage returns, and makes each apostrophe straight. */
export function plain(body: Body): string {
  return (body ?? '').replace(/[*_`\r]/g, '').replaceAll('\u2019', "'")
}

/** Returns the paragraphs that hold more than a heading. */
export function blocks(body: Body): string[] {
  return plain(body).split('\n\n').filter(block => !NO_TEXT.test(block))
}

/** Returns the first text that matches, cut to 160 characters, or `''`. */
export function asks(texts: readonly string[], hold: RegExp): string {
  const found = texts.find(text => hold.test(text)) ?? ''
  return firstPart(found, SHOWN)
}

/** Returns the first paragraph on one line when it asks to wait, or `''`. */
export function waitFirst(body: Body, hold: RegExp): string {
  const [first = ''] = blocks(body)
  return asks([first.replaceAll('\n', ' ')], hold)
}

/** Returns the first line below the first paragraph that matches, or `''`. */
export function waitLower(body: Body, hold: RegExp): string {
  return asks(blocks(body).slice(1).flatMap(block => block.split('\n')), hold)
}
