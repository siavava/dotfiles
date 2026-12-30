/** The length and the order of text follow the locale of the caller. */
type Category = "LC_CTYPE" | "LC_COLLATE";

const collator = new Intl.Collator("en");

/** True if the environment selects UTF-8 text for a category. */
export function usesUtf8(category: Category): boolean {
  const env = process.env;
  const name = env.LC_ALL || env[category] || env.LANG || "";

  return /\.utf-?8$/i.test(name);
}

/** The length of a text: characters in a UTF-8 locale, bytes in others. */
export function textLength(text: string): number {
  if (usesUtf8("LC_CTYPE")) {
    return [...text].length;
  }

  return Buffer.byteLength(text);
}

/** Compares two texts in the sort order of the locale. */
export function compareText(left: string, right: string): number {
  if (usesUtf8("LC_COLLATE")) {
    return collator.compare(left, right);
  }

  return Buffer.compare(Buffer.from(left), Buffer.from(right));
}

/** Sorts texts and removes the repeated ones. */
export function sortUnique(texts: string[]): string[] {
  const sorted = [...texts].sort(compareText);

  return sorted.filter((text, index) => {
    const before = sorted[index - 1];

    return before === undefined || compareText(before, text) !== 0;
  });
}
