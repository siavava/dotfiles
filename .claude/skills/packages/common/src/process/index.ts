/** `@skills/common/process`: starts git, gh and other programs. */
export { askGh, GhFault, ghList, ghObject, ghPages, mustAskGh, orNull } from './gh.ts'
export { fetchOrigin, git, gitCode, gitInTime, gitText, isAncestor } from './git.ts'
export { ranTooLong, run } from './run.ts'
export type { RunOptions, RunResult, Sink } from './run.ts'
