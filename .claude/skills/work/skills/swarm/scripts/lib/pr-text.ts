/** Counts and lengths that `pr.ts facts` shows. */
import { byCodePoint, sortedSet } from './text.ts'

/** A text and how many times a list holds it. */
interface Counted {
  text: string
  count: number
}

function countEach(texts: readonly string[]): Counted[] {
  return sortedSet(texts)
    .map(text => ({ text, count: texts.filter(item => item === text).length }))
}

/** Writes a count and its text on one line, with single spaces. */
function countedLine({ text, count }: Counted): string {
  // A count fills four places, so 1000 and more have no space before them.
  return `${String(count).padStart(4)} ${text}`.replace(/ +/g, ' ')
}

/** Returns the texts with their counts, in the order of the texts. */
export function countLines(texts: readonly string[]): string[] {
  return countEach(texts).map(countedLine)
}

/** Returns the same with the largest count first. Equal counts go from z to a. */
export function countLinesDown(texts: readonly string[]): string[] {
  return countEach(texts)
    .sort((left, right) => right.count - left.count || byCodePoint(right.text, left.text))
    .map(countedLine)
}

/** Returns the length of a text in Unicode characters, in each locale. */
export function lengthOf(text: string): number {
  return [...text].length
}
