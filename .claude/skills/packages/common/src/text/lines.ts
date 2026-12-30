/** The lines of a text. */

const LINE_ENDS = /\r\n|[\n-\r\x1c-\x1e\x85\u2028\u2029]/

/** Returns a text without the line ends at its end, as `$(…)` does. */
export function chomp(text: string): string {
  return text.replace(/\n+$/, '')
}

function withoutLastEmpty(lines: string[]): string[] {
  return lines.at(-1) === '' ? lines.slice(0, -1) : lines
}

/** Returns the lines of a text. A line feed is the only line end. */
export function linesOf(text: string): string[] {
  return withoutLastEmpty(text.split('\n'))
}

/** Returns the lines of a text, divided at the line ends of all scripts. */
export function splitLines(text: string): string[] {
  return withoutLastEmpty(text.split(LINE_ENDS))
}

/** Returns the first line of a text. */
export function firstLine(text: string): string {
  return text.split('\n', 1)[0] ?? ''
}

/** Returns the last lines of a text with their line ends. */
export function tailLines(text: string, count: number): string {
  return (text.match(/[^\n]*\n|[^\n]+$/g) ?? []).slice(-count).join('')
}
