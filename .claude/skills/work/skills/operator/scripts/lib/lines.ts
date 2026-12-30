/** The lines of an output that has no newline at its end. */
export function linesOf(text: string): string[] {
  return text === "" ? [] : text.split("\n");
}

/** Puts eight spaces before each line, for the detail under a check. */
export function indent(lines: string[]): string {
  return lines.map((line) => `        ${line}`).join("\n");
}
