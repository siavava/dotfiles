import { afterEach, expect, test } from "bun:test";
import {
  badSubjects,
  messageFault,
  signatureFaults,
} from "../lib/branch-checks.ts";
import { wideLines } from "../lib/line-width.ts";
import { attributionLines } from "../lib/merge-train.ts";
import { processesOf } from "../lib/processes.ts";
import { countChecks, stateOf } from "../lib/pull-request-state.ts";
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

test("an added line that starts with ++ counts as a file name", () => {
  const line = `+${"x".repeat(101)}`;
  const diff = ["+++ b/a.ts", line, `-${line}`, "+++ b/x.lock", line];
  expect(wideLines(diff.join("\n"))).toEqual([{ width: 101, file: "a.ts" }]);
});

test("a search for the worktree and this check are not its processes", () => {
  const lines = ["1 a /wt", "2 b /other", "3 grep /wt", "4 check-branch /wt"];
  expect(processesOf("/wt", lines)).toEqual(["1 a /wt"]);
});

test("a tab and a line end in a title become text", () => {
  const answer = {
    headRefOid: "s",
    mergeable: "MERGEABLE",
    state: "OPEN",
    title: "a\tb\\\n",
    statusCheckRollup: [{ conclusion: null, status: "QUEUED" }, {}],
  };
  expect(stateOf(answer)).toEqual({
    sha: "s",
    mergeable: "MERGEABLE",
    state: "OPEN",
    title: "a\\tb\\\\\\n",
    checks: "QUEUED,NONE",
  });
});

test("a result that is not known is red", () => {
  expect(countChecks("SUCCESS,QUEUED,FAILURE,STALE")).toEqual(
    { pending: 1, red: 2, total: 4 },
  );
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
  ["601 characters", "x".repeat(601), "", "body is 601 characters, over 600"],
])("the body of a squash commit: %s", (_, body, locale, fault) => {
  process.env.LC_ALL = locale || "C";
  expect(bodyFault(body)).toBe(fault);
});

test("each attribution line of a merged message counts", () => {
  expect(attributionLines("a\nGenerated with b\nCo-Authored-By: c")).toBe(2);
});
