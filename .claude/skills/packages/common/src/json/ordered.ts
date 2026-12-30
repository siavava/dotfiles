/**
 * JSON that keeps the order of the keys and the form of a number. An object of
 * JavaScript puts a key such as `12` before all others, so an object is a
 * `Map` here.
 */
import { byCodePoint } from '../text/index.ts'
import { parseJson, readJsonText } from './parse.ts'

/** A number with its text in the file. */
export class JsonNumber {
  readonly source: string

  constructor(source: string) {
    this.source = source
  }
}

/** An object of a JSON text, in the order of the text. */
export type JsonObject = Map<string, Value>

/** A value of a JSON text, with each number as it stands there. */
export type Value =
  | null
  | boolean
  | string
  | JsonNumber
  | Value[]
  | JsonObject

/** A value of a JSON text, with normal numbers. */
export type Json = string | number | boolean | null | Json[] | JsonMap

/** An object of a JSON text with normal numbers. */
export type JsonMap = Map<string, Json>

const SPACE = /[ \t\n\r]*/y
const PLAIN = /null|true|false|NaN|-?Infinity|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][-+]?\d+)?/y

const SHORT_ESCAPES: Record<string, string> = {
  '"': '\\"',
  '\\': '\\\\',
  '\b': '\\b',
  '\f': '\\f',
  '\n': '\\n',
  '\r': '\\r',
  '\t': '\\t',
}

const QUOTE = 0x22
const BACKSLASH = 0x5c
const FIRST_PRINTED = 0x20

/** Reads one JSON text. Each fault is a `SyntaxError`. */
class Reader {
  private place = 0
  private readonly text: string

  constructor(text: string) {
    this.text = text
  }

  read(): Value {
    const value = this.value()

    if (this.next() !== '') {
      throw new SyntaxError('Extra data')
    }

    return value
  }

  /** Returns the next character that is not a space, or an empty text. */
  private next(): string {
    this.take(SPACE)
    return this.text.charAt(this.place)
  }

  private take(pattern: RegExp): string {
    pattern.lastIndex = this.place
    const found = pattern.exec(this.text)?.[0] ?? ''
    this.place += found.length
    return found
  }

  private need(mark: string): void {
    if (this.next() !== mark) {
      throw new SyntaxError(`Expecting '${mark}'`)
    }

    this.place++
  }

  private value(): Value {
    const next = this.next()

    if (next === '"') {
      return this.string()
    }

    if (next === '{') {
      return this.object()
    }

    if (next === '[') {
      return this.list()
    }

    return this.plain()
  }

  private plain(): Value {
    const found = this.take(PLAIN)

    if (found === '') {
      throw new SyntaxError('Expecting value')
    }

    if (found === 'null') {
      return null
    }

    return found === 'true' || found === 'false'
      ? found === 'true'
      : new JsonNumber(found)
  }

  /** Reads the items of an object or a list up to its end mark. */
  private items(end: string, item: () => void): void {
    this.place++

    if (this.next() === end) {
      this.place++
      return
    }

    item()

    while (this.next() !== end) {
      this.need(',')
      item()
    }

    this.place++
  }

  private object(): JsonObject {
    const object: JsonObject = new Map()

    this.items('}', () => {
      if (this.next() !== '"') {
        throw new SyntaxError('Expecting property name')
      }

      const key = this.string()
      this.need(':')
      object.set(key, this.value())
    })

    return object
  }

  private list(): Value[] {
    const list: Value[] = []
    this.items(']', () => list.push(this.value()))
    return list
  }

  private string(): string {
    const start = this.place
    let end = start + 1
    let code = this.text.charCodeAt(end)

    while (code !== QUOTE) {
      // A text that ends here gives NaN, and no comparison with it is true.
      if (!(code >= FIRST_PRINTED)) {
        throw new SyntaxError('Invalid string')
      }

      end += code === BACKSLASH ? 2 : 1
      code = this.text.charCodeAt(end)
    }

    this.place = end + 1
    return JSON.parse(this.text.slice(start, this.place))
  }
}

/** Returns the value of a JSON text, or throws a `SyntaxError`. */
export function readValue(text: string): Value {
  return new Reader(text).read()
}

/** Changes each number of a value to a normal one. */
function withNumbers(value: Value): Json {
  if (value instanceof JsonNumber) {
    return Number(value.source)
  }

  if (Array.isArray(value)) {
    return value.map(withNumbers)
  }

  return value instanceof Map
    ? new Map([...value].map(([key, item]) => [key, withNumbers(item)]))
    : value
}

/** Returns the value of a JSON text. Throws a `JsonError` for a fault. */
export function parseOrdered(text: string): Json {
  // This names the place of a fault, and refuses NaN and Infinity.
  parseJson(text)
  return withNumbers(readValue(text))
}

/** Reads a JSON file. Throws a `JsonError` for each fault. */
export function readOrdered(path: string): Json {
  return parseOrdered(readJsonText(path))
}

/** Returns a text as a JSON string that holds only ASCII characters. */
export function asciiJson(text: string): string {
  const inner = text.replace(
    /["\\]|[^ -~]/g,
    mark => SHORT_ESCAPES[mark]
      ?? `\\u${mark.charCodeAt(0).toString(16).padStart(4, '0')}`,
  )

  return `"${inner}"`
}

/** Returns the items between two marks, with one space for each level. */
function block(marks: string, items: string[], level: number): string {
  if (items.length === 0) {
    return marks
  }

  const inner = `\n${' '.repeat(level + 1)}`
  return `${marks[0]}${inner}${items.join(`,${inner}`)}\n${' '.repeat(level)}${marks[1]}`
}

/**
 * Returns a value as JSON with sorted keys, one space for each level and only
 * ASCII characters.
 */
export function sortedJson(value: Json, level = 0): string {
  if (typeof value === 'string') {
    return asciiJson(value)
  }

  if (Array.isArray(value)) {
    return block('[]', value.map(item => sortedJson(item, level + 1)), level)
  }

  if (value instanceof Map) {
    const items = [...value]
      .sort(([one], [two]) => byCodePoint(one, two))
      .map(([key, item]) => `${asciiJson(key)}: ${sortedJson(item, level + 1)}`)
    return block('{}', items, level)
  }

  return JSON.stringify(value)
}
