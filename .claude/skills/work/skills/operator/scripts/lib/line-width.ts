import { indent } from "./lines.ts";
import { sortUnique } from "./locale.ts";
import type { Report } from "./report.ts";
import { git } from "./spawn.ts";

const PREFERRED = 100;
const MOST = 130;
const SHOWN = 5;

/**
 * Files that tools write. Each dot is any character, so "src/block" also
 * matches.
 */
const GENERATED = new RegExp(
  "(^|/)(__snapshots__/|.*.lock$|.*lock.json$|.*.cloc$|.*.svg$|.*.snap$)",
);

/** The length of the prefix "+++ b/" before a file name. */
const NAME_START = 6;

export interface WideLine {
  width: number;
  file: string;
}

/**
 * Finds the added lines over 100 columns in a diff. Each character of `diff`
 * is one byte, so the width is a number of bytes.
 */
export function wideLines(diff: string): WideLine[] {
  const wide: WideLine[] = [];
  let file = "";

  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ ")) {
      file = line.slice(NAME_START);
    } else if (line.startsWith("+") && !GENERATED.test(file)) {
      const width = line.length - 1;

      if (width > PREFERRED) {
        wide.push({ width, file });
      }
    }
  }

  return wide;
}

export function checkWidth(report: Report, base: string): void {
  const diff = git(
    ["diff", "--unified=0", `${base}...HEAD`],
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
