/** The options and the pull requests that the command names. */
import { WrongInput } from '@skills/common/output'

export interface Options {
  /** The names of the required checks. */
  checks: string[]
  trailer: string
  /** One "N|subject" for each pull request. */
  specs: string[]
}

/** Reads the options. "-c x" and "-cx" are the same, and "--" ends them. */
export function readOptions(args: readonly string[]): Options {
  const options = { checks: 'check', trailer: '' }
  let rest = args

  while (/^-./.test(rest[0] ?? '') && rest[0] !== '--') {
    const [option = '', next] = rest
    const letter = option.slice(1, 2)
    const joined = option.slice(2)
    const value = joined || next

    if (letter !== 'c' && letter !== 't') {
      throw new WrongInput(`illegal option -- ${letter}`)
    }

    if (value === undefined) {
      throw new WrongInput(`option requires an argument -- ${letter}`)
    }

    options[letter === 'c' ? 'checks' : 'trailer'] = value
    rest = rest.slice(joined ? 1 : 2)
  }

  const specs = rest[0] === '--' ? rest.slice(1) : rest
  return { ...options, checks: readNames(options.checks), specs: [...specs] }
}

function readNames(list: string): string[] {
  const names = list.split(',').map(name => name.trim())

  if (names.includes('')) {
    throw new WrongInput(`empty check name in -c "${list}"`)
  }

  return names
}

/** Divides "N|subject" at the first bar. Without a bar, both are the text. */
export function parseSpec(spec: string): { number: string, subject: string } {
  const bar = spec.indexOf('|')

  return {
    number: bar < 0 ? spec : spec.slice(0, bar),
    subject: spec.slice(bar + 1),
  }
}
