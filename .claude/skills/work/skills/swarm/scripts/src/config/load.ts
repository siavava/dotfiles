/**
 * The configuration of a swarm: the file that SWARM_CONFIG names, with its
 * defaults and checks. phases/setup.md explains each field. The field names
 * are those of the file.
 */
import { existsSync, mkdirSync, readdirSync } from 'node:fs'

import { holds, homeFolder } from '@skills/common/files'
import { JsonError, readJson } from '@skills/common/json'
import { fail } from '@skills/common/output'
import { shellWords, strip } from '@skills/common/text'

import { safePath } from './safe-path.ts'

/** One repository of the configuration. */
export interface Repo {
  /** `<owner>/<name>` on GitHub. */
  gh: string
  /** The absolute path of the clone. */
  clone: string
  base: string
  min_checks: number
  no_ci: boolean
  push: 'ask' | 'yes'
  merge: 'ask' | 'green'
  /** The user's own words that allow `push` or `merge`. */
  word: string
  heavy: boolean
  level_clone: boolean
  pin_worktree: boolean
  ci_wait_minutes: number
  /** Shell text or prompt text. A list of lines is joined with spaces. */
  gates: string
  prepare: string
  clean: string
}

/** The configuration with its defaults and with absolute paths. */
export interface Config {
  project: string
  scratch: string
  state: string
  worktrees: string
  ledger: string
  packages: string
  scopes: string
  operator_skill: string
  /** An empty text when `auto` finds no folder of this session. */
  transcripts: string
  disk_path: string
  min_free_gib: number
  heavy_slots: number
  model: string
  max_columns: number
  title_max: number
  title_form: string
  title_re: string
  sections: string[]
  merge_prefix: string
  generated_commit: string
  hold_re: string
  narration_re: string
  attribution_re: string
  clean_ignored: string[]
  /** Prompt texts. A list of lines is joined with spaces. */
  context: string
  standard: string
  machine: string
  never: string
  repos: Record<string, Repo>
}

/** Why `transcripts` is an empty text. */
export const NO_SESSION = 'auto found no session'

/** The prompt texts that the file can hold as a list of lines. */
export const TEXTS = ['context', 'standard', 'machine', 'never'] as const

/** The same for a repository. */
export const REPO_TEXTS = ['gates', 'prepare', 'clean'] as const

const FOLDERS = ['scratch', 'state', 'worktrees'] as const
const PATHS = [
  ...FOLDERS,
  'ledger',
  'packages',
  'scopes',
  'operator_skill',
] as const
const REPO_FIELDS = ['gh', 'clone', 'ci_wait_minutes', 'gates'] as const

/** The squash subject of the operator skill has at most 72 characters. */
const TITLE_LIMIT = 72

/**
 * A body that asks to wait. The scripts first remove * _ and ` and make each
 * apostrophe straight. The match ignores case.
 */
const HOLD = "(do not|don't|must not|should not|not to|cannot|can't) (yet )?"
  + '(be )?merged?\\b|not ready to (merge|be merged)|'
  + 'merge (it |this )?(only )?(after|with|together)\\b|'
  + '(must|should|has to|needs to|to) wait\\b|\\bwaits? (for|until)\\b|'
  + '\\bhold (this|the|it|until|off)\\b|\\bblocked (by|on)\\b'

/** A body tells what the change does, not who asked for it. */
const NARRATION = '(owner|user) (asked|wanted|approved|requested)|'
  + 'approved by|follow-up from|per the brief|turned it down|'
  + 'claude code'

/** The value of each field that the file can leave out. */
export const DEFAULTS = {
  operator_skill: '~/.claude/skills/work/skills/operator',
  transcripts: 'auto',
  disk_path: '/',
  min_free_gib: 25,
  heavy_slots: 4,
  model: 'opus',
  max_columns: 100,
  title_max: TITLE_LIMIT,
  title_form: '(type): a lowercase clause',
  title_re: '^\\([a-z]+\\): [a-z0-9]',
  sections: ['Why', 'What', 'Verification'],
  merge_prefix: '',
  generated_commit: 'git alt commit',
  hold_re: HOLD,
  narration_re: NARRATION,
  attribution_re: 'co-authored-by: claude|generated with|noreply@anthropic',
  clean_ignored: [
    'node_modules',
    'target',
    'dist',
    'build',
    'coverage',
    '.nuxt',
    '.output',
    '.next',
    '.turbo',
    '.cache',
    '.venv',
    '__pycache__',
    '.DS_Store',
  ],
  context: '',
  standard: '',
  machine: '',
  never: '',
}

const REPO_DEFAULTS = {
  base: 'main',
  min_checks: 0,
  no_ci: false,
  push: 'ask',
  merge: 'ask',
  word: '',
  heavy: false,
  level_clone: false,
  pin_worktree: false,
  prepare: '',
  clean: '',
}

/** An object of the file before its checks. */
type Fields = Record<string, unknown>

function isObject(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Returns a text that the file can hold as a list of lines. */
function joined(name: string, value: unknown): string {
  const text = Array.isArray(value) ? value.join(' ') : value

  if (typeof text !== 'string') {
    fail(`"${name}" is not a text or a list of texts`)
  }

  return text
}

/** Returns the transcript folder of this session, or an empty text. */
function sessionTranscripts(): string {
  const session = process.env.CLAUDE_CODE_SESSION_ID

  if (!session) {
    return ''
  }

  const home = process.env.CLAUDE_CONFIG_DIR || `${homeFolder()}/.claude`
  const found = projectFolders(`${home}/projects`)
    .map(folder => `${folder}/${session}`)
    .filter(folder => existsSync(folder))

  return found.length === 1 ? `${found[0]}/subagents/workflows` : ''
}

function projectFolders(root: string): string[] {
  try {
    return readdirSync(root)
      .filter(name => !name.startsWith('.'))
      .map(name => `${root}/${name}`)
  } catch {
    return []
  }
}

/** Reads the file and adds the defaults. */
function readFields(path: string): Fields {
  let read: unknown

  try {
    read = readJson(path)
  } catch (error) {
    if (error instanceof JsonError) {
      fail(`${path}: ${error.message}`)
    }

    throw error
  }

  if (!isObject(read)) {
    fail(`${path}: the file does not hold an object`)
  }

  return { ...DEFAULTS, ...read }
}

function requireFields(path: string, fields: Fields): void {
  for (const key of [...PATHS, 'project']) {
    if (!(key in fields)) {
      fail(`${path}: no field "${key}"`)
    }
  }
}

/** Makes each path absolute, and joins each text. */
function resolveFields(fields: Fields): void {
  for (const key of PATHS) {
    fields[key] = safePath(key, fields[key])
  }

  fields.transcripts = fields.transcripts === 'auto'
    ? sessionTranscripts()
    : safePath('transcripts', fields.transcripts)

  for (const key of TEXTS) {
    fields[key] = joined(key, fields[key])
  }
}

function checkTitleMax(value: unknown): void {
  if (typeof value !== 'number' || !(value > 0 && value <= TITLE_LIMIT)) {
    fail(`"title_max" is over ${TITLE_LIMIT}`)
  }
}

/** Returns the entries of "repos", or stops when there are none. */
function reposOf(path: string, repos: unknown): Fields {
  if (!repos || (isObject(repos) && Object.keys(repos).length === 0)) {
    fail(`${path}: no repository in "repos"`)
  }

  if (!isObject(repos)) {
    fail(`${path}: "repos" is not an object`)
  }

  return repos
}

/** Returns the repositories with their defaults, in the order of the file. */
function loadRepos(repos: Fields): Record<string, Repo> {
  return Object.fromEntries(
    Object.entries(repos).map(([name, repo]) => [name, loadRepo(name, repo)]),
  )
}

/** Returns the entry of one repository with its defaults. */
function loadRepo(name: string, repo: unknown): Repo {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)) {
    fail(`the repository name "${name}" has a character that is not safe`)
  }

  if (!isObject(repo)) {
    fail(`repository "${name}" is not an object`)
  }

  const missing = REPO_FIELDS.filter(key => !(key in repo))

  if (missing.length > 0) {
    fail(`repository "${name}" has no ${missing.join(', ')}`)
  }

  const entry: Fields = { ...REPO_DEFAULTS, ...repo }
  entry.clone = safePath(`${name}.clone`, entry.clone)

  for (const key of REPO_TEXTS) {
    entry[key] = joined(`${name}.${key}`, entry[key])
  }

  checkRules(name, entry)
  return entry as unknown as Repo
}

/** Stops when the rules for the checks, a push or a merge are not complete. */
function checkRules(name: string, entry: Fields): void {
  const { min_checks: checks, push, merge } = entry

  if (!Number.isInteger(checks) || ((checks as number) < 1 && !entry.no_ci)) {
    fail(`"${name}": min_checks is not 1 or more, and no_ci is not true`)
  }

  if (
    (push !== 'ask' && push !== 'yes')
    || (merge !== 'ask' && merge !== 'green')
  ) {
    fail(`"${name}": push is "ask" or "yes", and merge is "ask" or "green"`)
  }

  if ((push !== 'ask' || merge !== 'ask') && !entry.word) {
    fail(`"${name}": "word" must hold the user's own words with the date`)
  }
}

/** Stops when a folder that the scripts clean holds a home or a clone. */
function refuseWideFolders(config: Config): void {
  const clones = Object.values(config.repos).map(repo => repo.clone)

  for (const key of FOLDERS) {
    for (const inner of [homeFolder(), ...clones]) {
      if (holds(config[key], inner)) {
        fail(`"${key}" holds ${inner}`)
      }
    }
  }
}

/**
 * Returns the configuration with the defaults and absolute paths. Stops with
 * exit code 2 for each fault that makes a script unsafe. It writes nothing.
 */
export function loadConfig(): Config {
  const path = process.env.SWARM_CONFIG

  if (!path) {
    fail('set SWARM_CONFIG to the path of swarm.json')
  }

  const fields = readFields(path)
  requireFields(path, fields)
  resolveFields(fields)

  const repos = reposOf(path, fields.repos)
  checkTitleMax(fields.title_max)
  fields.repos = loadRepos(repos)

  const config = fields as unknown as Config
  refuseWideFolders(config)
  return config
}

/**
 * Loads the configuration and makes the scratch, state and worktrees folders.
 */
export function openConfig(): Config {
  const config = loadConfig()

  for (const key of FOLDERS) {
    mkdirSync(config[key], { recursive: true })
  }

  return config
}

/** A repository that a script works on. */
export interface RepoInUse extends Repo {
  /** The name of the repository in the configuration. */
  name: string
  /** The folder of its squash messages, `<state>/msgs/<name>`. */
  messages: string
}

/** Returns a repository, or undefined when the configuration has none. */
export function findRepo(config: Config, name: string): Repo | undefined {
  return Object.hasOwn(config.repos, name) ? config.repos[name] : undefined
}

/**
 * Returns a repository and makes the folder of its squash messages. Stops with
 * exit code 2 when the configuration does not have it.
 */
export function useRepo(config: Config, name: string): RepoInUse {
  const repo = findRepo(config, name)

  if (!repo) {
    fail(`no repository "${name}" in the configuration`)
  }

  const messages = `${config.state}/msgs/${name}`
  mkdirSync(messages, { recursive: true })
  return { ...repo, name, messages }
}

/** Returns the names of `sections`. A name can hold a space. */
export function namesOf(list: readonly string[]): string[] {
  return [...list].map(name => strip(String(name))).filter(Boolean)
}

/**
 * Returns the words of `clean_ignored`. A space divides an item, so
 * "dist build" is two words.
 */
export function wordsOf(list: readonly string[]): string[] {
  return shellWords([...list].join(' '))
}
