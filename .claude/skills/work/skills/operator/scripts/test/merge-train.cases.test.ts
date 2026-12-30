import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import type { Answer, Answers } from "./fake-gh.ts";
import { Sandbox } from "./support.ts";

const box = new Sandbox();
beforeEach(() => box.reset());
afterAll(() => box.remove());

const SHA = "0123456789abcdef";
const VIEW = "pr view 5 --repo a/b --json headRefOid,mergeable,state,title,"
  + "statusCheckRollup";
const BASE = "pr view 5 --repo a/b --json baseRefName";
const MERGED = "pr view 5 --repo a/b --json state,mergeCommit";
const COMPARE = `api repos/a/b/compare/main...${SHA}`;

type Check = { conclusion?: string | null; status?: string; state?: string };

const GREEN: Check[] = [
  { conclusion: "SUCCESS", status: "COMPLETED" },
  { conclusion: "SKIPPED" },
  { conclusion: "NEUTRAL" },
];

function pull(checks: Check[], more: object = {}): Answer {
  return {
    json: {
      headRefOid: SHA,
      mergeable: "MERGEABLE",
      state: "OPEN",
      title: "(web): add a thing",
      statusCheckRollup: checks,
      ...more,
    },
  };
}

/** The answers for a pull request that merges, with some replaced. */
function answers(more: Answers = {}): Answers {
  return {
    [VIEW]: [pull(GREEN)],
    [BASE]: [{ json: { baseRefName: "main" } }],
    [COMPARE]: [{ json: { behind_by: 0 } }],
    "pr merge 5": [{ text: "one\ntwo\nthree\n", stderr: "four\n" }],
    [MERGED]: [{ json: { state: "MERGED", mergeCommit: { oid: "c0ffee" } } }],
    "api repos/a/b/commits/c0ffee": [
      { json: { commit: { message: "x\n\nCo-authored-by: evilalt <e>" } } },
    ],
    ...more,
  };
}

function check(more: Answers = {}, env = {}, args = ["5"]) {
  box.answers(answers(more));

  return box.check("merge-train.ts", {
    args,
    env: {
      REPO: "a/b",
      MSG_DIR: `${box.case}/msgs`,
      LOG_DIR: `${box.case}/logs`,
      WAIT_SECONDS: "0",
      ...env,
    },
  });
}

beforeEach(() => {
  box.write("msgs/5.body", "It adds a thing.\n");
  box.write("logs/.keep", "");
});

describe("merge-train.ts", () => {
  test.each([
    ["REPO", {}],
    ["MSG_DIR", { REPO: "a/b" }],
  ])("%s is required", (_, env) => {
    const options = { args: ["5"], env };
    const now = box.check("merge-train.ts", options);
    expect(now.code).toBe(1);
  });

  test("a merge", () => {
    const now = check();
    expect(now.code).toBe(0);
    expect(now.stdout).toBe(
      "#5 green on 01234567: SUCCESS,SKIPPED,NEUTRAL\n"
        + "#5 merge exit 0 -> MERGED c0ffee\n"
        + "#5 message attribution lines: 1\ntrain done\n",
    );
    expect(now.files["logs/merge-5.log"]).toBe("one\ntwo\nthree\nfour\n");
  });

  test("a merged one, then one to merge", () => {
    const done = pull([], { state: "MERGED" });
    const now = check(
      { [VIEW.replace("5", "4")]: [done] },
      {},
      ["4", "5"],
    );
    expect(now.stdout).toStartWith("#4 already merged\n#5 green");
  });

  test("the default folder for logs", () => {
    box.answers(answers());
    const env = {
      REPO: "a/b",
      MSG_DIR: `${box.case}/msgs`,
      TMPDIR: `${box.case}/logs/`,
    };
    const options = { args: ["5"], env };
    const now = box.check("merge-train.ts", options);
    expect(now.files["logs/merge-5.log"]).toContain("one");
  });

  test.each<[string, Check[], number]>([
    ["FAILURE", [{ conclusion: "FAILURE" }, { status: "QUEUED" }], 1],
    ["a commit status, which has no status field", [{ state: "ERROR" }], 3],
    ["TIMED_OUT", [...GREEN, { conclusion: "TIMED_OUT" }], 1],
    ["COMPLETED", [{ conclusion: "", status: "COMPLETED" }], 1],
    ["each pending state", [
      { conclusion: null },
      { conclusion: "", status: "PENDING" },
      { status: "QUEUED" },
      { status: "IN_PROGRESS" },
      { status: "WAITING" },
      { status: "REQUESTED" },
      { status: "EXPECTED" },
    ], 3],
    ["no checks", [], 3],
  ])("the checks: %s", (_, checks, code) => {
    expect(check({ [VIEW]: [pull(checks)] }).code).toBe(code);
  });

  test("a red check comes before a conflict", () => {
    const more = { mergeable: "CONFLICTING" };
    const red = pull([{ conclusion: "FAILURE" }], more);
    expect(check({ [VIEW]: [red] }).code).toBe(1);
    expect(check({ [VIEW]: [pull(GREEN, more)] }).code).toBe(2);
  });

  test("polls until the checks are green", () => {
    const wait = pull([{ status: "QUEUED" }]);
    const unknown = pull(GREEN, { mergeable: "UNKNOWN" });
    const failed = { code: 1, stderr: "no network\n" };
    const now = check(
      { [VIEW]: [wait, failed, unknown, pull(GREEN)] },
      { WAIT_SECONDS: "60" },
    );
    expect(now.code).toBe(0);
    expect(now.files["gh/used-pr_view_5___repo_a_b___json_headRefOid_mergeable"
      + "_state_title_statusCheckRollup"]).toBe("4");
    expect(now.stderr).toBe("no network\n");
  });

  test("too few checks, no answer and an unknown merge state", () => {
    expect(check({}, { MIN_CHECKS: "4" }).code).toBe(3);
    expect(check({}, { MIN_CHECKS: "3" }).code).toBe(0);
    expect(check({ [VIEW]: [{ code: 1 }] }).stdout).toBe(
      "#5 STOP: timed out; checks: ; mergeable: \n",
    );
    const closed = pull(GREEN, { state: "CLOSED", mergeable: "UNKNOWN" });
    expect(check({ [VIEW]: [closed] }).code).toBe(3);
  });

  test("another base", () => {
    const base = { [BASE]: [{ json: { baseRefName: "stack" } }] };
    expect(check(base).code).toBe(7);
    const compare = COMPARE.replace("main", "stack");
    const more = { ...base, [compare]: [{ json: { behind_by: 0 } }] };
    expect(check(more, { BASE: "stack" }).code).toBe(0);
    expect(check({ [BASE]: [{ code: 1 }] }).stdout).toContain("base is , not");
  });

  test("behind the base", () => {
    const behind = { [COMPARE]: [{ json: { behind_by: 3 } }] };
    expect(check(behind).code).toBe(6);
    expect(check(behind, { ALLOW_BEHIND: "0" }).code).toBe(6);
    expect(check(behind, { ALLOW_BEHIND: "1" }).code).toBe(0);
    const error = { [COMPARE]: [{ text: '{"message":"no"}', code: 1 }] };
    expect(check(error).stdout).toContain('head is {"message":"no"} commit(s)');
  });

  test("a body with a list", () => {
    box.write("msgs/5.body", "- a\n");
    expect(check().stdout).toContain("commit message: body holds a list");
  });

  test("no body file", () => {
    const now = check({}, { MSG_DIR: "/none" });
    expect(now.stdout).toContain("commit message: no /none/5.body");
  });

  test.each<[string, string, string | undefined, number]>([
    ["72 characters", "x".repeat(67), undefined, 0],
    ["73 characters", "x".repeat(68), undefined, 5],
    ["a subject file", "x".repeat(90), "(web): short\nrest\n", 0],
    ["an empty subject file", "x".repeat(90), "", 5],
  ])("the subject: %s", (_, title, subject, code) => {
    if (subject !== undefined) {
      box.write("msgs/5.subject", subject);
    }

    const more = { [VIEW]: [pull(GREEN, { title })] };
    expect(check(more).code).toBe(code);
  });

  test("GitHub refuses the merge", () => {
    const open = { [MERGED]: [{ json: { state: "OPEN", mergeCommit: null } }] };
    const refused = {
      "pr merge 5": [{ text: "a\nb\n", stderr: "c\n", code: 1 }],
    };
    const now = check({ ...open, ...refused });
    expect(now.code).toBe(4);
    expect(now.stdout).toContain("#5 merge exit 1 -> OPEN \n");
    expect(now.stdout).toEndWith("#5 STOP: not merged: b\nc\n");
    expect(check({ ...refused }).code).toBe(0);
    expect(check({ ...open, "pr merge 5": [{}] }).code).toBe(4);
    expect(check({ [MERGED]: [{ code: 1 }] }).code).toBe(4);
  });

  test("no folder for logs", () => {
    box.answers(answers({ [MERGED]: [{ json: { state: "OPEN" } }] }));
    const now = box.check("merge-train.ts", {
      args: ["5"],
      env: { REPO: "a/b", MSG_DIR: `${box.case}/msgs`, LOG_DIR: "/none" },
    });
    expect(now.code).toBe(4);
  });
});
