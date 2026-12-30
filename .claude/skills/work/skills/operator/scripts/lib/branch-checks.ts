import { indent, linesOf } from "./lines.ts";
import type { Report } from "./report.ts";
import { git } from "./spawn.ts";

const BOT = "evilalt";
const SUBJECT = /^[0-9a-f]+ \([a-z]+\): [^A-Z]/u;

export function checkBranchName(report: Report): void {
  const branch = git(["rev-parse", "--abbrev-ref", "HEAD"]).text;

  if (branch.startsWith("claude/")) {
    report.fail(`branch '${branch}' has the claude/ prefix`);
  } else {
    report.ok(`branch ${branch}`);
  }
}

/** Checks the base and the number of commits, and returns that number. */
export function checkBase(report: Report, base: string): string {
  const test = git(["merge-base", "--is-ancestor", base, "HEAD"]);

  if (test.code === 0) {
    report.ok(`${base} is an ancestor`);
  } else {
    report.fail(`${base} is not an ancestor of HEAD`);
  }

  const count = git(["rev-list", "--count", `${base}..HEAD`]).text;

  if (count === "0") {
    report.fail(`no commits over ${base}`);
  }

  return count;
}

/** The commits that break the signature rule, one log line for each. */
export interface SignatureFaults {
  unsigned: string[];
  signedBot: string[];
}

/** Reads log lines "<hash> <signature> <author> <subject>". */
export function signatureFaults(lines: string[]): SignatureFaults {
  const commits = lines.map((line) => {
    const [, signature, author] = line.trim().split(/[ \t]+/);

    return { line, signed: signature === "G", bot: author === BOT };
  });

  return {
    unsigned: commits
      .filter(({ signed, bot }) => !signed && !bot)
      .map(({ line }) => line),
    signedBot: commits
      .filter(({ signed, bot }) => signed && bot)
      .map(({ line }) => line),
  };
}

export function checkSignatures(
  report: Report,
  base: string,
  count: string,
): void {
  const lines = log("%h %G? %an %s", base);
  const { unsigned, signedBot } = signatureFaults(lines);

  if (unsigned.length > 0) {
    report.fail("authored commits without a good signature:");
    console.log(indent(unsigned));
  } else if (signedBot.length > 0) {
    report.fail(`${BOT} commits that are signed:`);
    console.log(indent(signedBot));
  } else {
    report.ok(`${count} commits, authored ones signed`);
  }
}

/** Returns the lines "<hash> <subject>" that do not have the right form. */
export function badSubjects(lines: string[]): string[] {
  return lines.filter((line) => !SUBJECT.test(line));
}

export function checkSubjects(report: Report, base: string): void {
  const bad = badSubjects(log("%h %s", base));

  if (bad.length > 0) {
    report.fail("subjects not in the form '(type): lowercase clause':");
    console.log(indent(bad));
  } else {
    report.ok("commit subjects");
  }
}

/** Says what is wrong in the text of the commit messages, or nothing. */
export function messageFault(messages: string): string | undefined {
  if (/co-authored-by: claude|generated with/i.test(messages)) {
    return "attribution in a commit message";
  }

  if (messages.includes("—")) {
    return "em-dash in a commit message";
  }

  return undefined;
}

export function checkMessages(report: Report, base: string): void {
  const fault = messageFault(log("%B", base).join("\n"));

  if (fault === undefined) {
    report.ok("commit messages");
  } else {
    report.fail(fault);
  }
}

function log(format: string, base: string): string[] {
  return linesOf(git(["log", `--format=${format}`, `${base}..HEAD`]).text);
}
