/** Git with an identity and a signing key of its own. */
import { readFileSync } from 'node:fs'

import { putFile } from './folders.ts'
import { mustRun } from './programs.ts'

/** The variables that point git to the files of `signedGit`. */
export function gitEnv(folder: string): Record<string, string> {
  return {
    GIT_CONFIG_GLOBAL: `${folder}/gitconfig`,
    GIT_CONFIG_NOSYSTEM: '1',
  }
}

/**
 * Writes a git configuration into a folder: the identity `Tester`, the branch
 * `main`, and a fresh key that signs each commit. Use it with `gitEnv`. Git
 * starts no work in the background, because the folder goes away.
 */
export function signedGit(folder: string): void {
  const key = `${folder}/key`
  mustRun(['ssh-keygen', '-q', '-t', 'ed25519', '-N', '', '-f', key])
  putFile(
    `${folder}/signers`,
    `tester@example.org ${readFileSync(`${key}.pub`, 'utf8')}`,
  )
  putFile(`${folder}/gitconfig`, `[user]
  name = Tester
  email = tester@example.org
  signingkey = ${key}
[init]
  defaultBranch = main
[gpg]
  format = ssh
[gpg "ssh"]
  allowedSignersFile = ${folder}/signers
[commit]
  gpgsign = true
[maintenance]
  auto = false
[gc]
  auto = 0
`)
}
