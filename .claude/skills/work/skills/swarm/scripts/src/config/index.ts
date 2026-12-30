/** The configuration that `SWARM_CONFIG` names, and its patterns. */
export { pathFaults, secretFaults } from './check.ts'
export {
  DEFAULTS,
  findRepo,
  loadConfig,
  namesOf,
  NO_SESSION,
  openConfig,
  useRepo,
  wordsOf,
} from './load.ts'
export type { Config, Repo, RepoInUse } from './load.ts'
export {
  firstLineWith,
  matchAround,
  patternFaults,
  patternOf,
  toRegExp,
} from './pattern.ts'
export type { PatternField } from './pattern.ts'
