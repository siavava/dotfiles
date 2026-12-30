/** The order of text and the kinds of space follow the locale of the caller. */
type Category = "LC_CTYPE" | "LC_COLLATE";

const collator = new Intl.Collator("en");

/** True if the environment selects UTF-8 text for a category. */
export function usesUtf8(category: Category): boolean {
  const env = process.env;
  const name = env.LC_ALL || env[category] || env.LANG || "";

  return /\.utf-?8$/i.test(name);
}

/** The number of Unicode characters of a text, the same in each locale. */
export function textLength(text: string): number {
  return [...text].length;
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
