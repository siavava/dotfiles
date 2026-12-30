#!/usr/bin/env -S bun --no-env-file --config=/dev/null
/**
 * A stand-in for gh. $FAKE_GH/answers.json maps the start of a command, such
 * as "pr view 5", to a list of answers. Each call takes the next answer, and
 * the last one stays. The longest start that fits a call wins.
 * $FAKE_GH/calls gets the arguments of each call. A call without an answer ends
 * with exit code 9.
 */
import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";

export interface Answer {
  json?: unknown;
  text?: string;
  stderr?: string;
  code?: number;
}

export type Answers = Record<string, Answer[]>;

function next(folder: string, command: string): Answer | undefined {
  const all = JSON.parse(readFileSync(`${folder}/answers.json`, "utf8"));
  const answers = all as Answers;
  const key = Object.keys(answers)
    .filter((start) => `${command} `.startsWith(`${start} `))
    .sort((left, right) => right.length - left.length)[0];

  if (key === undefined) {
    return undefined;
  }

  const file = `${folder}/used-${key.replace(/\W/g, "_")}`;
  const used = existsSync(file) ? Number(readFileSync(file, "utf8")) : 0;
  writeFileSync(file, String(used + 1));
  const list = answers[key] ?? [];

  return list[Math.min(used, list.length - 1)];
}

function main(): void {
  const folder = process.env.FAKE_GH ?? "";
  const args = process.argv.slice(2);
  appendFileSync(`${folder}/calls`, `${JSON.stringify(args)}\n`);
  const answer = next(folder, args.join(" "));

  if (answer?.json !== undefined) {
    process.stdout.write(`${JSON.stringify(answer.json)}\n`);
  }

  process.stdout.write(answer?.text ?? "");
  process.stderr.write(answer?.stderr ?? "");
  process.exitCode = answer ? answer.code ?? 0 : 9;
}

if (import.meta.main) {
  main();
}
