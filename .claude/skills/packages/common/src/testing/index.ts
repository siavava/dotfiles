/** `@skills/common/testing`: the parts that the tests of more than one skill use. */
export { changedFiles, filesBelow, makeFolder, putFile, removeFolder } from './folders.ts'
export type { FileTexts } from './folders.ts'
export type { Answer, Answers } from './gh-answers.ts'
export { mustRun, runMerged, runProgram } from './programs.ts'
export type { Ended, Env, ProgramOptions } from './programs.ts'
export { gitEnv, signedGit } from './signed-git.ts'
export { BUN_LINE, installGh, putAnswers, putProgram } from './stand-ins.ts'
