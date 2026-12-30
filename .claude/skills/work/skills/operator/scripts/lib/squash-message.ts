import { existsSync, readFileSync, statSync } from "node:fs";
import { linesOf } from "./lines.ts";
import { textLength, usesUtf8 } from "./locale.ts";
import { trimNewlines } from "./spawn.ts";

const SUBJECT_MOST = 72;
const BODY_MOST = 600;
const BOT_TRAILER = /^co-authored-by: evilalt /i;

/** The text of a pull request that can become a commit message. */
export interface Titled {
  number: string;
  title: string;
}

export function bodyFile(folder: string, number: string): string {
  return `${folder}/${number}.body`;
}

/** The subject of the squash commit. <n>.subject replaces the title. */
export function squashSubject(folder: string, pr: Titled): string {
  const file = `${folder}/${pr.number}.subject`;
  const text = hasText(file)
    ? readFileSync(file, "utf8").split("\n")[0]
    : pr.title;

  return `${text} (#${pr.number})`;
}

/** Says why the commit message of a pull request is unfit, or nothing. */
export function messageFault(folder: string, pr: Titled): string | undefined {
  const file = bodyFile(folder, pr.number);

  if (!hasText(file)) {
    return `no ${file}`;
  }

  return subjectFault(squashSubject(folder, pr))
    ?? bodyFault(readFileSync(file, "utf8"));
}

function hasText(file: string): boolean {
  return existsSync(file) && statSync(file).size > 0;
}

function subjectFault(subject: string): string | undefined {
  const length = textLength(subject);

  if (length <= SUBJECT_MOST) {
    return undefined;
  }

  return `subject is ${length} characters, over ${SUBJECT_MOST}: ${subject}`;
}

/** The body is one paragraph line. The trailer of the bot does not count. */
export function bodyFault(body: string): string | undefined {
  const lines = linesOf(trimNewlines(body))
    .filter((line) => line !== "" && !BOT_TRAILER.test(line));
  const length = textLength(lines.join("\n"));

  if (lines.some(isListItem)) {
    return "body holds a list";
  }

  if (lines.length > 1) {
    return "body is more than one paragraph line";
  }

  if (length > BODY_MOST) {
    return `body is ${length} characters, over ${BODY_MOST}`;
  }

  return undefined;
}

function isListItem(line: string): boolean {
  const space = usesUtf8("LC_CTYPE") ? "\\s" : "[ \\t-\\r]";

  return new RegExp(`^${space}*([-*]|[0-9]+\\.) `).test(line);
}
