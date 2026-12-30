/** Work on more than one item at the same time. */
import { holdOutput, terminal, type HeldOutput, type Output } from './output.ts'
import { inSubshell, type Work } from './stop.ts'

/** The result of `sideBySide`. */
export interface SideBySide {
  /** 1 when one or more calls failed, 0 when none did. */
  code: 0 | 1
  /** The normal text of the calls, in the order of the items. */
  text: string
}

/**
 * Calls the work for each item at the same time and holds what each call
 * writes to its `output`. A `Stop` in one call ends only that call. The error
 * text goes to `errors`, or for `'merged'` into the text of its item.
 *
 * The work must not write to `terminal` and must not keep state outside of the
 * call, because the calls run side by side.
 */
export async function sideBySide<Item>(
  items: readonly Item[],
  work: (item: Item, output: Output) => Work,
  errors: Output | 'merged' = terminal,
): Promise<SideBySide> {
  const outputs: HeldOutput[] = items.map(() => holdOutput(errors))

  const codes = await Promise.all(items.map((item, index) => {
    const output = outputs[index]!
    return inSubshell(() => work(item, output), output)
  }))

  return {
    code: codes.some(code => code !== 0) ? 1 : 0,
    text: outputs.map(output => output.text()).join(''),
  }
}
