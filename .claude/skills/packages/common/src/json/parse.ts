/**
 * JSON files. `JSON.parse` reads the text. Only after an error does the scanner
 * here find its place. The error texts are those of the `json` module of Python.
 */
import { osErrorText, readText } from '../files/index.ts'

/** An error in a JSON text or in the read of its file. */
export class JsonError extends Error {}

/** A fault of a JSON text and its place in UTF-16 units. */
class Fault extends Error {
  readonly place: number

  constructor(text: string, place: number) {
    super(text)
    this.place = place
  }
}

/** Reads a JSON text only to find its first fault. */
class Scanner {
  private place = 0
  private readonly text: string

  constructor(text: string) {
    this.text = text
  }

  /** Throws the first fault of the full text. */
  scan(): void {
    this.skipSpace()
    this.value()
    this.skipSpace()

    if (this.place < this.text.length) {
      throw new Fault('Extra data', this.place)
    }
  }

  private skipSpace(): void {
    while (' \t\n\r'.includes(this.text[this.place] ?? 'end')) {
      this.place++
    }
  }

  private take(pattern: RegExp): boolean {
    pattern.lastIndex = this.place
    const found = pattern.exec(this.text)
    this.place += found?.[0].length ?? 0
    return found !== null
  }

  private value(): void {
    const next = this.text[this.place]

    if (next === '"') {
      this.string()
    } else if (next === '{') {
      this.members('}', () => this.member())
    } else if (next === '[') {
      this.members(']', () => this.value())
    } else if (!this.take(
      /null|true|false|NaN|-?Infinity|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][-+]?\d+)?/y,
    )) {
      throw new Fault('Expecting value', this.place)
    }
  }

  /** Reads the items of an object or a list up to its end mark. */
  private members(end: string, item: () => void): void {
    this.place++
    this.skipSpace()

    if (this.text[this.place] === end) {
      this.place++
      return
    }

    while (true) {
      item()
      this.skipSpace()

      if (this.text[this.place] === end) {
        this.place++
        return
      }

      this.need(',', "Expecting ',' delimiter")
      this.skipSpace()
    }
  }

  private member(): void {
    if (this.text[this.place] !== '"') {
      throw new Fault(
        'Expecting property name enclosed in double quotes',
        this.place,
      )
    }

    this.string()
    this.skipSpace()
    this.need(':', "Expecting ':' delimiter")
    this.skipSpace()
    this.value()
  }

  private need(mark: string, text: string): void {
    if (this.text[this.place] !== mark) {
      throw new Fault(text, this.place)
    }

    this.place++
  }

  private string(): void {
    const start = this.place
    this.place++

    while (true) {
      this.take(/[^"\\\u0000-\u001f]+/y)
      const next = this.text[this.place]

      if (next === '"') {
        this.place++
        return
      }

      if (next === '\\') {
        this.escape(start)
      } else if (next === undefined) {
        throw new Fault('Unterminated string starting at', start)
      } else {
        throw new Fault('Invalid control character at', this.place)
      }
    }
  }

  private escape(start: number): void {
    const mark = this.text[this.place + 1]

    if (mark === undefined) {
      throw new Fault('Unterminated string starting at', start)
    }

    if (mark === 'u') {
      // An escape at the end of the text is a fault, also with four digits.
      if (!this.take(/\\u[0-9a-fA-F]{4}(?=[\s\S])/y)) {
        throw new Fault('Invalid \\uXXXX escape', this.place + 1)
      }
    } else if (!this.take(/\\["\\/bfnrt]/y)) {
      throw new Fault('Invalid \\escape', this.place)
    }
  }
}

/** Returns a fault with its line, its column and its place in characters. */
function placedText(fault: Fault, text: string): string {
  const before = text.slice(0, fault.place)
  const line = before.split('\n').length
  const column = [...before.slice(before.lastIndexOf('\n') + 1)].length + 1
  return `${fault.message}: line ${line} column ${column} (char ${[...before].length})`
}

/** Returns the fault of a JSON text and its place, or null for no fault. */
export function jsonFault(text: string): string | null {
  if (text.startsWith('\ufeff')) {
    return 'Unexpected UTF-8 BOM (decode using utf-8-sig): line 1 column 1 (char 0)'
  }

  try {
    new Scanner(text).scan()
    return null
  } catch (error) {
    if (error instanceof Fault) {
      return placedText(error, text)
    }

    throw error
  }
}

/** Returns the value of a JSON text, or throws a `JsonError`. */
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch (error) {
    // The scanner accepts NaN and Infinity, which `JSON.parse` refuses.
    throw new JsonError(jsonFault(text) ?? String(error))
  }
}

/** Reads the text of a JSON file. Throws a `JsonError` for each fault. */
export function readJsonText(path: string): string {
  try {
    return readText(path)
  } catch (error) {
    throw new JsonError(
      error instanceof TypeError
        ? "'utf-8' codec can't decode the file"
        : osErrorText(error, path),
    )
  }
}

/** Reads a JSON file. Throws a `JsonError` for each fault. */
export function readJson(path: string): unknown {
  return parseJson(readJsonText(path))
}
