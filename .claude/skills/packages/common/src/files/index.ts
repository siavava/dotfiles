/** `@skills/common/files`: files, paths, the free space and system errors. */
export { freeGib, freeText, fullGib, shortGib } from './disk.ts'
export { errorName, errorNumber, osErrorText, reasonOf } from './errors.ts'
export { hasText, isFolder, readText, textOfFile } from './files.ts'
export { expandUser, holds, homeFolder, realPath, withoutEndSlashes } from './paths.ts'
