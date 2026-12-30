/** The state and the facts of a pull request before a merge. */
export {
  hasSection,
  labelsAskToWait,
  waitFirst,
  waitLower,
} from './body/index.ts'
export { areaOf, folderOf, sharedFolders, unsignedOf } from './branch/index.ts'
export { proofText, provesPass } from './checks.ts'
export { ci } from './ci.ts'
export { facts } from './facts.ts'
export { faultOfRuns, runsFault } from './github/index.ts'
export type { OpenPullRequest, WorkflowRun } from './github/index.ts'
export { ready, rowsOf } from './ready.ts'
export { countLines, countLinesDown, Report } from './report/index.ts'
export { listedReasons, splitSeen, watch } from './watch.ts'
