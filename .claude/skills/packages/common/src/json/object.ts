/** The objects of a JSON text that `JSON.parse` read. */

/** A JSON object. A field can be absent or null. */
export type JsonFields = Record<string, unknown>

/** Tells if a value is a JSON object, and not a list or null. */
export function isObject(value: unknown): value is JsonFields {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
