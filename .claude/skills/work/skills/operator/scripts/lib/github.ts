import { gh, trimNewlines } from "./spawn.ts";

/** A JSON object of an answer. A field can be absent or null. */
export type Fields = Record<string, unknown>;

/** GitHub gave no answer. This says nothing about the pull request. */
export class GithubFault extends Error {}

/** Asks gh for a JSON object. A call that fails is a fault. */
export function askGithub(args: string[]): Fields {
  const call = `gh ${args.slice(0, 3).join(" ")}`;
  const { code, text } = gh(args);

  if (code !== 0) {
    throw new GithubFault(`${call} failed with exit code ${code}`);
  }

  const answer = parse(text);

  if (typeof answer !== "object" || answer === null) {
    throw new GithubFault(`${call} gave no JSON object`);
  }

  return answer as Fields;
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Reads one value from an answer. A null value gives an empty text. */
export function askText(
  args: string[],
  read: (answer: Fields) => unknown,
): string {
  return trimNewlines(String(read(askGithub(args)) ?? ""));
}
