/**
 * The whitespace and the line ends of a ledger file. They are more than those
 * of JavaScript, and existing ledgers depend on them.
 */
const SPACE = "\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a"
  + "\\u2028\\u2029\\u202f\\u205f\\u3000";
const SPACES = new RegExp(`[${SPACE}]+`);
const EDGES = new RegExp(`^[${SPACE}]+|[${SPACE}]+$`, "g");
const LINE_END = /\r\n|[\n\v\f\r\x1c-\x1e\x85\u2028\u2029]/;

/** Removes the whitespace at both ends. */
export function strip(text: string): string {
  return text.replace(EDGES, "");
}

/** The words between whitespace. */
export function words(text: string): string[] {
  return text.split(SPACES).filter((word) => word !== "");
}

/** The lines of a text. A line end at the end adds no empty line. */
export function splitLines(text: string): string[] {
  const lines = text.split(LINE_END);

  if (lines.at(-1) === "") {
    lines.pop();
  }

  return lines;
}

/** The short form of a path. It keeps each "..", and "//" at the start. */
export function plainPath(text: string): string {
  let root = text.startsWith("/") ? "/" : "";

  if (/^\/\/(?!\/)/.test(text)) {
    root = "//";
  }

  const parts = text.split("/").filter((part) => part !== "" && part !== ".");

  return root + parts.join("/") || ".";
}
