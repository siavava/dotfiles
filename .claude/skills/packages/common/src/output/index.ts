/** `@skills/common/output`: what a script prints, and how it ends. */
export { holdOutput, terminal, writeBytes } from './output.ts'
export type { HeldOutput, Output } from './output.ts'
export { sideBySide } from './side-by-side.ts'
export type { SideBySide } from './side-by-side.ts'
export { fail, inSubshell, runMain, Stop, WrongInput } from './stop.ts'
export type { Work } from './stop.ts'
