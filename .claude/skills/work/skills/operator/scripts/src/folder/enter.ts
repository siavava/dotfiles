/** The working folder of a script. */
import { reasonOf } from '@skills/common/files'
import { WrongInput } from '@skills/common/output'

/** Changes the working folder, or stops with exit code 2. */
export function enterFolder(folder: string): void {
  try {
    process.chdir(folder)
  } catch (error) {
    throw new WrongInput(`cd: ${folder}: ${reasonOf(error)}`)
  }
}
