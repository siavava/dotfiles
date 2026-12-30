const SECTIONS = [
  { label: "New", letter: "A" },
  { label: "Changed", letter: "M" },
  { label: "Renamed", letter: "R" },
  { label: "Deleted", letter: "D" },
];

/** Makes the Files block of a pull request from `--name-status` output. */
export function filesBlock(status: string): string {
  const lines = status.replaceAll("\0", "").split("\n");
  const sections = SECTIONS
    .map(({ label, letter }) => section(lines, label, letter))
    .join("");

  return `<details><summary>Files</summary>\n\n${sections}</details>\n`;
}

/** A renamed file has two names. The last one is the new name. */
function section(lines: string[], label: string, letter: string): string {
  const rows = lines
    .filter((line) => line.startsWith(letter))
    .map((line) => `- \`${line.split("\t").at(-1)}\``);

  return rows.length === 0 ? "" : `${label}:\n\n${rows.join("\n")}\n\n`;
}
