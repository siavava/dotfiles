import { gh, trimNewlines } from "./spawn.ts";

/** A JSON object of an answer. A field can be absent or null. */
export type Fields = Record<string, unknown>;

/**
 * Asks gh for JSON and reads one value from it. A null value gives an empty
 * text. If gh fails, the result is its output: `gh api` prints the message of
 * GitHub there, and `gh pr view` prints nothing.
 */
export function askText(
  args: string[],
  read: (answer: Fields) => unknown,
): string {
  const { code, text } = gh(args);

  if (code !== 0 || text === "") {
    return text;
  }

  return trimNewlines(String(read(JSON.parse(text) as Fields) ?? ""));
}
