/** The values of a transcript, and the texts that show them. */
import { JsonNumber, type JsonObject, type Value } from './ordered-json.ts'
import { strip } from './text.ts'

/** An error with a reason for the user. It needs no stack. */
export class Expected extends Error {}

const WHOLE = /^[+-]?\d+(?:_\d+)*$/

const ESCAPES: Record<string, string> = {
  '\\': '\\\\',
  '\n': '\\n',
  '\r': '\\r',
  '\t': '\\t',
}

/** Returns a whole number such as ` +1_000 `, or null for all other texts. */
export function wholeNumber(text: string): number | null {
  const [found] = WHOLE.exec(strip(text)) ?? []
  return found === undefined ? null : Number(found.replaceAll('_', ''))
}

function escaped(mark: string): string {
  const code = mark.codePointAt(0)!
  const digits = code.toString(16)

  if (code < 0x100) {
    return `\\x${digits.padStart(2, '0')}`
  }

  return code < 0x10000
    ? `\\u${digits.padStart(4, '0')}`
    : `\\U${digits.padStart(8, '0')}`
}

function quoted(text: string): string {
  const mark = text.includes("'") && !text.includes('"') ? '"' : "'"
  const inner = text.replace(
    /[\\\p{C}\p{Z}]/gu,
    found => found === ' ' ? found : ESCAPES[found] ?? escaped(found),
  )
  return mark + (mark === "'" ? inner.replaceAll("'", "\\'") : inner) + mark
}

/** Returns a fraction in the shortest form, such as `1e-07`. */
function fractionText(value: number): string {
  if (!Number.isFinite(value)) {
    return Number.isNaN(value) ? 'nan' : value > 0 ? 'inf' : '-inf'
  }

  const [digits = '', power = '0'] = value.toExponential().split('e')
  const exponent = Number(power)
  const sign = Object.is(value, -0) ? '-' : ''

  if (exponent < -4 || exponent >= 16) {
    const size = String(Math.abs(exponent)).padStart(2, '0')
    return `${digits}e${exponent < 0 ? '-' : '+'}${size}`
  }

  const places = Math.max(1, digits.replace(/^-?\d\.?/, '').length - exponent)
  return sign + value.toFixed(places)
}

function numberText({ source }: JsonNumber): string {
  if (/^-?\d+$/.test(source)) {
    return source === '-0' ? '0' : source
  }

  return fractionText(Number(source))
}

/** Returns a value as it shows in a list: a text has quotes. */
export function repr(value: Value): string {
  if (value === null) {
    return 'None'
  }

  if (typeof value === 'boolean') {
    return value ? 'True' : 'False'
  }

  if (typeof value === 'string') {
    return quoted(value)
  }

  if (value instanceof JsonNumber) {
    return numberText(value)
  }

  if (Array.isArray(value)) {
    return `[${value.map(repr).join(', ')}]`
  }

  const fields = [...value].map(([key, item]) => `${quoted(key)}: ${repr(item)}`)
  return `{${fields.join(', ')}}`
}

/** Returns a value as it shows alone: a text has no quotes. */
export function str(value: Value): string {
  return typeof value === 'string' ? value : repr(value)
}

/** Tells if a value is not empty, zero, false or null. */
export function isTrue(value: Value): boolean {
  if (value instanceof JsonNumber) {
    return Number(value.source) !== 0
  }

  if (Array.isArray(value)) {
    return value.length > 0
  }

  return value instanceof Map ? value.size > 0 : Boolean(value)
}

function kindOf(value: Value): string {
  if (value === null) {
    return 'NoneType'
  }

  if (value instanceof JsonNumber) {
    return /^-?\d+$/.test(value.source) ? 'int' : 'float'
  }

  if (typeof value === 'string') {
    return 'str'
  }

  return typeof value === 'boolean' ? 'bool' : Array.isArray(value) ? 'list' : 'dict'
}

function objectOf(value: Value): JsonObject {
  if (!(value instanceof Map)) {
    throw new TypeError(`'${kindOf(value)}' object has no attribute 'get'`)
  }

  return value
}

/** Returns a field of an object, or the default when it is not there. */
export function get(value: Value, key: string, normal: Value = null): Value {
  const found = objectOf(value).get(key)
  return found === undefined ? normal : found
}

/** Returns a field that must exist. */
export function need(value: Value, key: string): Value {
  const found = objectOf(value).get(key)

  if (found === undefined) {
    throw new Expected(quoted(key))
  }

  return found
}

/** Returns a value that must be a text. */
export function textOf(value: Value): string {
  if (typeof value !== 'string') {
    throw new TypeError(`'${kindOf(value)}' object is not a text`)
  }

  return value
}

/**
 * Returns a text that UTF-8 can hold, or throws. Half of a pair of UTF-16
 * units is no character, and no file can hold it.
 */
export function writable(text: string): string {
  if (!text.isWellFormed()) {
    throw new TypeError("'utf-8' codec can't encode the text: surrogates not allowed")
  }

  return text
}
