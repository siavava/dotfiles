import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Answer, Answers } from "./fake-gh.ts";

const FOLDER = join(import.meta.dir, "..");
const SCRIPT = join(FOLDER, "merge-loop.ts");

const root = mkdtempSync(join(tmpdir(), "merge-loop-test."));
const gh = join(root, "gh");
const bin = join(root, "bin");

beforeEach(() => {
  mkdirSync(bin, { recursive: true });
  const stand = join(import.meta.dir, "fake-gh.ts");
  program("gh", `exec "${process.execPath}" "${stand}" "$@"`);
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

function program(name: string, text: string): void {
  writeFileSync(join(bin, name), `#!/bin/sh\n${text}\n`, { mode: 0o755 });
}

interface Outcome {
  code: number | null;
  stdout: string;
  stderr: string;
  calls: string;
}

function run(args: string[], answers: Answers): Outcome {
  rmSync(gh, { recursive: true, force: true });
  mkdirSync(gh);
  writeFileSync(join(gh, "calls"), "");
  writeFileSync(join(gh, "answers.json"), JSON.stringify(answers));

  const result = spawnSync(SCRIPT, args, {
    cwd: root,
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      FAKE_GH: gh,
      POLL_SECONDS: "0",
    },
    encoding: "utf8",
    input: "",
    timeout: 100_000,
  });

  return {
    code: result.status,
    stdout: result.stdout.replace(/^\d\d:\d\d:\d\d /gm, "<time> "),
    stderr: result.stderr,
    calls: readFileSync(join(gh, "calls"), "utf8"),
  };
}

/** Runs the script and compares its outcome with the stored one. */
function check(args: string[], answers: Answers = {}): Outcome {
  const outcome = run(args, answers);
  expect({ ...outcome, calls: shorten(outcome.calls) }).toMatchSnapshot();

  return outcome;
}

/** Writes a call that repeats many times on one line. */
function shorten(calls: string): string {
  return calls.replace(/^(.*)\n(?:\1\n){20,}/gm, (all, call) => {
    return `${call}<${all.split("\n").length - 1} times>\n`;
  });
}

const HEAD = "0123456789abcdef";

function pull(
  mergeable: string,
  checks: object[],
  headRefOid = HEAD,
): Answer {
  return { json: { mergeable, headRefOid, statusCheckRollup: checks } };
}

const GREEN = pull("MERGEABLE", [
  { name: "check", conclusion: "SUCCESS" },
  { context: "Vercel", state: "SUCCESS" },
  { name: "other", conclusion: "FAILURE" },
]);
const WAITS = pull("MERGEABLE", [{ name: "check", conclusion: null }]);
const CONFLICT = pull("CONFLICTING", []);
const UNKNOWN = pull("UNKNOWN", []);
const VIEW = "--json mergeable,headRefOid,statusCheckRollup";

/** The answers for one pull request, which merges in the end. */
function merges(number: string, ...states: Answer[]): Answers {
  return {
    [`pr view ${number} ${VIEW}`]: states,
    [`pr view ${number} --json state`]: [{ json: { state: "MERGED" } }],
    [`pr merge ${number}`]: [{ text: `gh merged ${number}\n` }],
    [`pr comment ${number}`]: [{ text: "url\n", stderr: "note\n" }],
  };
}

describe("merge-loop.ts", () => {
  test("a fault in the arguments ends with exit code 1", () => {
    expect(check(["-c"]).code).toBe(1);
  });

  test("two green pull requests", () => {
    const answers = { ...merges("1", GREEN), ...merges("2", GREEN) };
    const now = check(
      ["-c", "check,Vercel", "-t", "by x", "1|a|b", "2"],
      answers,
    );
    expect(now.code).toBe(0);
    expect(now.stdout).toContain(
      "<time> PR 1 green at 01234567; merging\ngh merged 1\n<time> merged 1\n",
    );
    expect(now.calls).toContain('"--subject","a|b","--body","by x"]');
  });

  test("polls, and asks for one rebase for each head", () => {
    const moved = pull("CONFLICTING", [], "fedcba9876543210");
    const states = [UNKNOWN, CONFLICT, CONFLICT, moved, { code: 1 }, WAITS];
    const now = check(["-ccheck", "1|a"], merges("1", ...states, GREEN));
    expect(now.code).toBe(0);
    expect(now.stdout.match(/asking dependabot/g)?.length).toBe(2);
    expect(now.stderr).toBe("note\nnote\n");
  });

  test.each([
    ["FAILURE", "check"],
    ["SUCCESS", "error-pages"],
  ])("%s of %s is red", (conclusion, name) => {
    const red = pull("MERGEABLE", [{ name, conclusion }]);
    const now = check(["-c", name, "1|a", "2|b"], merges("1", red));
    expect(now.code).toBe(2);
  });

  test("tries again after gh refuses a merge", () => {
    const answers = merges("1", GREEN);
    answers["pr merge 1"] = [{ code: 1, stderr: "no\n" }, {}];
    const now = check(["1|a"], answers);
    expect([now.code, now.stderr]).toEqual([0, "no\n"]);
  });

  test("a merge that GitHub does not show", () => {
    const answers = merges("1", GREEN);
    answers["pr view 1 --json state"] = [{ json: { state: "OPEN" } }];
    const now = check(["1|a", "2|b"], answers);
    expect(now.code).toBe(3);
    expect(now.stdout).toEndWith("PR 1 not merged; stopping\n");
  });

  test("two results for one check, up to the last of 180 tries", () => {
    const passed = { name: "check", conclusion: "SUCCESS" };
    const answers = merges("1", pull("MERGEABLE", [passed, passed]));
    const now = check(["1|a"], answers);
    expect(now.calls.split("\n").length - 1).toBe(181);
    expect([now.code, now.stdout]).toEqual([0, "<time> all merged\n"]);
  }, 120_000);
});
