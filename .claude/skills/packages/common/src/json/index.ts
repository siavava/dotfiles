/** `@skills/common/json`: reads JSON, and names the place of a fault. */
export { jsonDocuments } from './documents.ts'
export { isObject } from './object.ts'
export type { JsonFields } from './object.ts'
export {
  asciiJson,
  JsonNumber,
  parseOrdered,
  readOrdered,
  readValue,
  sortedJson,
} from './ordered.ts'
export type { Json, JsonMap, JsonObject, Value } from './ordered.ts'
export { JsonError, jsonFault, parseJson, readJson } from './parse.ts'
