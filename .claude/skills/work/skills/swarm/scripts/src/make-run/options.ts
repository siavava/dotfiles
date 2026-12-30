/**
 * The arguments of make-run. An option can stand at each place, `--slots=2` and
 * a short form such as `--sl` are valid, and all after `--` is a name. The
 * fault texts are those of `argparse` in Python.
 */
import { plainWhole } from '@skills/common/numbers'

import { repr } from '#agents'

/** The options of the command line. */
export interface Options {
  /** 0 means those that are free. */
  slots: number
  stacked: boolean
  word: string
  noBrief: boolean
  /** The run file to write. */
  target: string
  /** The packages with their stages. */
  names: string[]
}

/** A fault of the arguments. */
export class ArgumentFault extends Error {}

/** Each option, and if it takes a value. */
const OPTIONS: Record<string, boolean> = {
  '--slots': true,
  '--stacked': false,
  '--word': true,
  '--no-brief': false,
}

/** An argument that looks like an option. `name` is null when none has it. */
interface Found {
  name: string | null
  value: string | null
}

/** Returns the option that an argument names, or null for a normal one. */
function optionIn(argument: string): Found | null {
  if (!argument.startsWith('-') || argument === '-') {
    return null
  }

  const cut = argument.indexOf('=')
  const start = cut === -1 ? argument : argument.slice(0, cut)
  const value = cut === -1 ? null : argument.slice(cut + 1)

  if (Object.hasOwn(OPTIONS, start)) {
    return { name: start, value }
  }

  const matches = start.startsWith('--')
    ? Object.keys(OPTIONS).filter(name => name.startsWith(start))
    : []

  if (matches.length > 1) {
    throw new ArgumentFault(
      `ambiguous option: ${argument} could match ${matches.join(', ')}`,
    )
  }

  if (matches.length === 1) {
    return { name: matches[0]!, value }
  }

  const isNumber = /^-\d+$|^-\d*\.\d+$/.test(argument)
  return isNumber || argument.includes(' ') ? null : { name: null, value: null }
}

/** The arguments of one read, and what it found up to now. */
class Reading {
  private readonly args: readonly string[]
  private readonly found = new Map<number, Found>()
  /** One sign for each argument: O option, A normal, - the first `--`. */
  private signs = ''
  private readonly extras: string[] = []
  private target: string | undefined
  private names: string[] | undefined
  private readonly options = { slots: 0, stacked: false, word: '', noBrief: false }

  constructor(args: readonly string[]) {
    this.args = args

    for (const [index, argument] of args.entries()) {
      this.signs += this.signOf(index, argument)
    }
  }

  private signOf(index: number, argument: string): string {
    if (this.signs.includes('-')) {
      return 'A'
    }

    if (argument === '--') {
      return '-'
    }

    const option = optionIn(argument)

    if (option === null) {
      return 'A'
    }

    this.found.set(index, option)
    return 'O'
  }

  read(): Options {
    let place = 0

    for (const [index, option] of this.found) {
      place = this.takeNormal(place, index)
      place = this.takeOption(place, option)
    }

    place = this.takeNormal(place, this.args.length)
    return this.result()
  }

  /** Takes the target and the names from a row of normal arguments. */
  private takeNormal(start: number, end: number): number {
    let place = start

    while (place < end) {
      const count = this.takePart(place)

      if (count === 0) {
        this.extras.push(...this.args.slice(place, end))
        break
      }

      place += count
    }

    return end
  }

  /** Takes what the open fields can hold, and returns the count. */
  private takePart(place: number): number {
    const signs = this.signs.slice(place)

    if (this.target === undefined) {
      const both = /^(-*A-*)(-*A[A-]*)/.exec(signs)
      const count = both?.[1]!.length ?? /^-*A-*/.exec(signs)?.[0].length ?? 0

      if (count > 0) {
        this.target = this.valuesAt(place, count)[0]
      }

      if (both) {
        this.names = this.valuesAt(place + count, both[2]!.length)
      }

      return both?.[0].length ?? count
    }

    const count = this.names ? 0 : /^-*A[A-]*/.exec(signs)?.[0].length ?? 0

    if (count > 0) {
      this.names = this.valuesAt(place, count)
    }

    return count
  }

  /** Returns arguments without the first `--`. */
  private valuesAt(place: number, count: number): string[] {
    const values = this.args.slice(place, place + count)
    const mark = values.indexOf('--')
    return mark === -1 ? values : values.toSpliced(mark, 1)
  }

  /** Takes an option with its value, and returns the next place. */
  private takeOption(place: number, { name, value }: Found): number {
    if (name === null) {
      this.extras.push(this.args[place]!)
      return place + 1
    }

    if (!OPTIONS[name]) {
      if (value !== null) {
        throw new ArgumentFault(
          `argument ${name}: ignored explicit argument ${repr(value)}`,
        )
      }

      this.options[name === '--stacked' ? 'stacked' : 'noBrief'] = true
      return place + 1
    }

    if (value === null && this.signs[place + 1] !== 'A') {
      throw new ArgumentFault(`argument ${name}: expected one argument`)
    }

    this.setValue(name, value ?? this.args[place + 1]!)
    return place + (value === null ? 2 : 1)
  }

  private setValue(name: string, value: string): void {
    if (name === '--word') {
      this.options.word = value
      return
    }

    const slots = plainWhole(value)

    if (slots === null) {
      throw new ArgumentFault(`argument --slots: invalid int value: ${repr(value)}`)
    }

    this.options.slots = slots
  }

  private result(): Options {
    const { target, names } = this

    if (target === undefined || names === undefined) {
      const missing = target === undefined ? 'target, names' : 'names'
      throw new ArgumentFault(`the following arguments are required: ${missing}`)
    }

    if (this.extras.length > 0) {
      throw new ArgumentFault(`unrecognized arguments: ${this.extras.join(' ')}`)
    }

    return { ...this.options, target, names }
  }
}

/** Returns the options of the command line, or throws an `ArgumentFault`. */
export function readOptions(args: readonly string[]): Options {
  return new Reading(args).read()
}
