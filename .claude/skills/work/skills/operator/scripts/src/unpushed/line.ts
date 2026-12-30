/** The line of a checkout with something to land. */
import { basename } from 'node:path'

import { isLanded, readCheckout, type Place } from './checkouts.ts'

/** A folder that cannot be read can hold a checkout with any name. */
export function isWanted({ path, fault }: Place, names: string[]): boolean {
  return fault !== undefined
    || names.length === 0
    || names.includes(basename(path))
}

/** Says what a checkout has to land or why it is not known, or nothing. */
export async function lineOf({ path, fault }: Place): Promise<string> {
  if (fault !== undefined) {
    return `FAULT ${fault}`
  }

  try {
    return await landingText(path)
  } catch (error) {
    return `FAULT ${error instanceof Error ? error.message : String(error)}`
  }
}

async function landingText(path: string): Promise<string> {
  const checkout = await readCheckout(path)

  if (isLanded(checkout)) {
    return checkout.fetched ? '' : 'FAULT origin gave no answer to a fetch'
  }

  const { branch, ahead, unpushed, dirty } = checkout

  return `${branch} ahead-of-main=${ahead} unpushed=${unpushed} dirty=${dirty}`
}
