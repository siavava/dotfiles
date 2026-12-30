import { unquoteName } from "./git-names.ts";
import { indent } from "./lines.ts";
import { sortUnique, textLength } from "./locale.ts";
import type { Report } from "./report.ts";
import { git } from "./spawn.ts";

const PREFERRED = 100;
const MOST = 130;
const SHOWN = 5;

/** Files that tools write: whole names, the ends of names, and a folder. */
const GENERATED_NAMES = ["lock.json"];
const GENERATED_ENDS = [".lock", "-lock.json", ".cloc", ".svg", ".snap"];
const GENERATED_FOLDER = "__snapshots__";

/** The start of a hunk: the numbers of removed and of added lines. */
const HUNK = /^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/;

export interface WideLine {
  width: number;
  file: string;
}

export function isGenerated(file: string): boolean {
  const parts = file.split("/");
  const name = parts.pop() ?? "";

  return parts.includes(GENERATED_FOLDER)
    || GENERATED_NAMES.includes(name)
    || GENERATED_ENDS.some((end) => name.endsWith(end));
}

/**
 * Finds the added lines over 100 columns in a diff with the prefixes "a/" and
 * "b/". Each character of `diff` is one byte. The width is a number of Unicode
 * characters. The counts of a hunk tell its lines from a file header.
 */
export function wideLines(diff: string): WideLine[] {
  const wide: WideLine[] = [];
  let file = "";
  let removed = 0;
  let added = 0;

  for (const line of diff.split("\n")) {
    if (removed > 0 && line.startsWith("-")) {
      removed -= 1;
    } else if (added > 0 && line.startsWith("+")) {
      added -= 1;
      const width = widthOf(line.slice(1));

      if (width > PREFERRED && !isGenerated(file)) {
        wide.push({ width, file });
      }
    } else if (line.startsWith("+++ ")) {
      file = fileOf(line);
    } else {
      const counts = HUNK.exec(line);
      removed = counts ? Number(counts[1] ?? 1) : removed;
      added = counts ? Number(counts[2] ?? 1) : added;
    }
  }

  return wide;
}

/** The file of a "+++ b/…" line. Git puts a tab after a name with a space. */
function fileOf(line: string): string {
  const name = line.slice("+++ ".length).replace(/\t$/, "");

  return unquoteName(name).replace(/^b\//, "");
}

function widthOf(bytes: string): number {
  return textLength(Buffer.from(bytes, "latin1").toString());
}

export function checkWidth(report: Report, base: string): void {
  const diff = git(
    [
      "-c",
      "core.quotePath=false",
      "diff",
      "--unified=0",
      "--no-color",
      "--no-ext-diff",
      "--src-prefix=a/",
      "--dst-prefix=b/",
      `${base}...HEAD`,
    ],
    { encoding: "latin1" },
  );
  const wide = wideLines(diff.text);
  const tooWide = wide.filter(({ width }) => width > MOST);

  if (tooWide.length > 0) {
    report.fail(`${tooWide.length} added lines over ${MOST} columns:`);
    console.log(firstLines(tooWide));
  } else if (wide.length > 0) {
    report.warn(`${wide.length} added lines over ${PREFERRED} columns:`);
    console.log(firstLines(wide));
  } else {
    report.ok("width of added lines");
  }
}

function firstLines(wide: WideLine[]): string {
  const lines = wide.map(({ width, file }) => {
    return `${width}\t${Buffer.from(file, "latin1").toString()}`;
  });

  return indent(sortUnique(lines).slice(0, SHOWN));
}
