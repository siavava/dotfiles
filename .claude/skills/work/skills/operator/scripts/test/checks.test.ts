import { afterEach, expect, test } from "bun:test";
import {
  badSubjects,
  messageFault,
  signatureFaults,
} from "../lib/branch-checks.ts";
import { checkState, countChecks } from "../lib/check-state.ts";
import { unquoteName } from "../lib/git-names.ts";
import { isGenerated, wideLines } from "../lib/line-width.ts";
import { attributionLines } from "../lib/merge-train.ts";
import { processesOf } from "../lib/processes.ts";
import { stateOf } from "../lib/pull-request-state.ts";
import { bodyFault } from "../lib/squash-message.ts";

const before = process.env.LC_ALL;

afterEach(() => {
  process.env.LC_ALL = before ?? "";
});

test("authored commits have a signature, and those of the bot do not", () => {
  const lines = ["a G Ann x", "b N Ann x", "c N evilalt x", "d G evilalt x"];
  expect(signatureFaults(lines)).toEqual({
    unsigned: ["b N Ann x"],
    signedBot: ["d G evilalt x"],
  });
});

test("a subject has a lowercase type and does not start with A to Z", () => {
  const good = ["ab1 (x): good", "ab1 (x): 1 digit", "ab1 (x): \u00c9cole"];
  const bad = [
    "ab1 (x): Upper",
    "ab1 x: no brackets",
    "ab1 (X): upper type",
    "ab1 (x):no space",
    "ab1 (a-b): dash",
  ];
  expect(badSubjects([...good, ...bad])).toEqual(bad);
});

test("a message has no em-dash and no attribution, except of the bot", () => {
  expect(messageFault("GENERATED WITH x")).toStartWith("attribution");
  expect(messageFault("a \u2014 b")).toStartWith("em-dash");
  expect(messageFault("Co-authored-by: evilalt")).toBeUndefined();
});

test("the counts of a hunk tell its lines from a file header", () => {
  const line = `+${"x".repeat(101)}`;
  const diff = [
    "--- a/a.ts",
    "+++ b/a.ts",
    "@@ -1 +1,3 @@ x",
    "--- a/old.lock",
    "+++ b/new.lock",
    `+++ ${"x".repeat(98)}`,
    line,
    "@@ -9,2 +11,0 @@",
    "-a",
    "-b",
    "--- a/x.lock",
    "+++ b/x.lock",
    "@@ -0,0 +1 @@",
    line,
  ];
  expect(wideLines(diff.join("\n"))).toEqual([
    { width: 101, file: "a.ts" },
    { width: 101, file: "a.ts" },
  ]);
});

test("a generated file has a plain name, end or folder", () => {
  const generated = [
    "bun.lock",
    "a/with space.lock",
    "package-lock.json",
    "lock.json",
    ".cloc",
    "a/__snapshots__/b.ts",
  ];
  const others = ["src/block", "block.json", "xsvg", "my__snapshots__/b.ts"];
  expect([...generated, ...others].filter(isGenerated)).toEqual(generated);
});

test("a quoted name of git becomes plain bytes", () => {
  expect(unquoteName('"caf\\303\\251 \\"a\\\\b\\t.md"'))
    .toBe('caf\xc3\xa9 "a\\b\t.md');
  expect(unquoteName('a"b"')).toBe('a"b"');
});

test("a search for the worktree and this check are not its processes", () => {
  const lines = ["1 a /wt", "2 b /other", "3 grep /wt", "4 check-branch /wt"];
  expect(processesOf("/wt", lines)).toEqual(["1 a /wt"]);
});

test("a tab and a line end in a title become text, a backslash stays", () => {
  const answer = {
    headRefOid: "s",
    mergeable: "MERGEABLE",
    state: "OPEN",
    title: "a\tb\\c\n",
    statusCheckRollup: [{ conclusion: null, status: "QUEUED" }, {}],
  };
  expect(stateOf(answer)).toEqual({
    sha: "s",
    mergeable: "MERGEABLE",
    state: "OPEN",
    title: "a\\tb\\c\\n",
    checks: "QUEUED,NONE",
    counts: { pending: 2, red: 0, total: 2 },
  });
});

test("a check run has a conclusion, and a commit status a state", () => {
  const states = {
    green: [
      { conclusion: "SUCCESS" },
      { conclusion: "SKIPPED" },
      { conclusion: "NEUTRAL" },
      { context: "error", state: "SUCCESS" },
    ],
    red: [
      { conclusion: "FAILURE" },
      { conclusion: "CANCELLED" },
      { conclusion: "TIMED_OUT" },
      { conclusion: "ACTION_REQUIRED" },
      { conclusion: "STARTUP_FAILURE" },
      { conclusion: "STALE" },
      { context: "success", state: "FAILURE" },
      { state: "ERROR" },
    ],
    pending: [
      { conclusion: "", status: "IN_PROGRESS" },
      { conclusion: null, status: "COMPLETED" },
      { state: "PENDING" },
      { state: "EXPECTED" },
      {},
    ],
  };

  for (const [state, checks] of Object.entries(states)) {
    expect(checks.map(checkState)).toEqual(checks.map(() => state as never));
  }

  const all = Object.values(states).flat();
  expect(countChecks(all)).toEqual({ pending: 5, red: 8, total: 17 });
});

const LIST = "body holds a list";
const LONG = "body is more than one paragraph line";
const UTF8 = "en_US.UTF-8";

test.each<[string, string, string, string | undefined]>([
  ["the trailer of the bot", "a\n\nco-authored-by: evilalt <e>", "", undefined],
  ["another trailer", "a\n\nCo-authored-by: other <e>\n", "", LONG],
  ["a star after spaces", " \t* a\n", "", LIST],
  ["a number after a line", "a\n12. b\n", "", LIST],
  ["marks that make no list", "-a 1.b *c*\n", "", undefined],
  ["a dash after a no-break space in UTF-8", "\u00a0- a\n", UTF8, LIST],
  ["600 characters", "x".repeat(600), "", undefined],
  ["600 characters that are not ASCII", "\u00e9".repeat(600), "", undefined],
  ["601 characters", "x".repeat(601), "", "body is 601 characters, over 600"],
])("the body of a squash commit: %s", (_, body, locale, fault) => {
  process.env.LC_ALL = locale || "C";
  expect(bodyFault(body)).toBe(fault);
});

test("each attribution line of a merged message counts", () => {
  expect(attributionLines("a\nGenerated with b\nCo-Authored-By: c")).toBe(2);
});
