import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { Sandbox } from "./support.ts";

const box = new Sandbox();
beforeEach(() => box.reset());
afterAll(() => box.remove());

const BOT = ["-c", "user.name=evilalt", "-c", "user.email=e@example.org"];
const WIDE = (count: number) => `${"x".repeat(count)}\n`;

const BODY = "## Why\n\na\n\n## What\n\nb\n\n## Verification\n\nc\n\n"
  + "<details><summary>Files</summary>\n</details>\n";

/** A pull request with the longest title. */
const PR = {
  title: `(web): ${"x".repeat(53)}`,
  headRefName: "add-thing",
  body: BODY,
};

beforeEach(() => {
  box.clone("wt");
  box.git("wt", "switch", "-qc", "task");
});

function check(args: string[] = [], env = {}) {
  return box.check(
    "check-branch.ts",
    { args: [`${box.case}/wt`, ...args], env },
    (text) => markProcesses(markCommits(text)),
  );
}

/** A fresh signing key gives each commit a new hash. */
function markCommits(text: string): string {
  const hashes = box.git("wt", "rev-list", "--all").split("\n");

  return text.replace(/\b[0-9a-f]{7,40}\b/g, (word) => {
    return hashes.some((hash) => hash.startsWith(word)) ? "<sha>" : word;
  });
}

/** The line is cut at 160 characters, so its end depends on the folder. */
function markProcesses(text: string): string {
  return text.replace(/^ {8} *\d+ (\/bin\/sh .*\/)z+$/gm, (line, command) => {
    expect(line.length).toBe(8 + 160);

    return `        <pid> ${command}<cut>`;
  });
}

function commitFile(path: string, text: string | Buffer, message: string) {
  box.write(`wt/${path}`, text);
  box.commit("wt", message);
}

describe("check-branch.ts", () => {
  test.each([
    ["no worktree", [], 1],
    ["an absent worktree", ["none"], 2],
    ["another option", ["wt", "--what"], 2],
    ["an option without a value", ["wt", "--base"], 1],
    ["a pull request that is not a number", ["wt", "--pr", ""], 1],
  ])("%s is refused", (_, args, code) => {
    const now = box.check("check-branch.ts", { args });
    expect([now.code, now.stdout]).toEqual([code, ""]);
  });

  test("a good branch", () => {
    commitFile("a.ts", "short\n", "(web): add a thing");
    box.commit("wt", "(deps): bump x", ...BOT, "-c", "commit.gpgsign=false");
    const now = check();
    expect(now.code).toBe(0);
    expect(now.stdout).toContain("ok    2 commits, authored ones signed\n");
  });

  test("no commits", () => {
    expect(check().stdout).toContain("FAIL  no commits over origin/main\n");
  });

  test("a claude/ branch that is behind its base", () => {
    box.git("wt", "switch", "-qc", "claude/x");
    box.commit("wt", "(x): y");
    box.git("wt", "switch", "-q", "main");
    box.commit("wt", "(x): newer");
    box.git("wt", "switch", "-q", "claude/x");
    const now = check(["--base", "main"]);
    expect(now.stdout).toContain("has the claude/ prefix");
    expect(now.stdout).toContain("FAIL  main is not an ancestor of HEAD");
  });

  test("commits without a signature", () => {
    box.commit("wt", "(x): one", "-c", "commit.gpgsign=false");
    box.commit("wt", "(x): two");
    box.commit("wt", "(x): three", "-c", "commit.gpgsign=false");
    const signers = "gpg.ssh.allowedSignersFile=/dev/null";
    box.commit("wt", "(x): four", "-c", signers);
    expect(check().stdout).toContain("without a good signature");
  });

  test("signed evilalt commits", () => {
    box.commit("wt", "(x): one", ...BOT);
    expect(check().stdout).toContain("FAIL  evilalt commits that are signed:");
  });

  test("a subject and a message that are not correct", () => {
    box.commit("wt", "(x): Upper\n\nCo-Authored-By: Claude <a@b>");
    const { stdout } = check();
    expect(stdout).toContain("FAIL  subjects not in the form");
    expect(stdout).toContain("FAIL  attribution in a commit message");
  });

  test("the limits of the width", () => {
    commitFile("a.ts", WIDE(100) + WIDE(101) + WIDE(130), "(x): y");
    expect(check().stdout).toContain("WARN  2 added lines over 100 columns:");
    commitFile("b.ts", WIDE(131), "(x): y");
    expect(check().stdout).toContain("FAIL  1 added lines over 130 columns:");
  });

  test("the first files with wide lines, without generated ones", () => {
    const names = [
      "bun.lock",
      "a b.lock",
      "src/block",
      "package-lock.json",
      ".cloc",
      "icon.svg",
      "a.snap",
      "src/__snapshots__/y",
      "my__snapshots__/z",
      "with space.ts",
      "B.ts",
      "a.ts",
      "z.ts",
    ];

    for (const name of names) {
      box.write(`wt/${name}`, WIDE(150) + WIDE(150));
    }

    box.commit("wt", "(x): y");
    const { stdout } = check([], { LC_ALL: "en_US.UTF-8" });
    expect(stdout).toContain("FAIL  12 added lines over 130 columns:");
    expect(stdout).toContain("150\tsrc/block\n");
  });

  test("a width is a number of characters, for each diff setting", () => {
    commitFile("caf\u00e9.ts", `${"\u00e9".repeat(100)}\n`, "(x): y");
    box.git("wt", "config", "diff.noprefix", "true");
    box.git("wt", "config", "color.ui", "always");
    expect(check([], { LC_ALL: "C" }).stdout).toContain("ok    width");
    commitFile("caf\u00e9.ts", `++ ${"\u00e9".repeat(98)}\n`, "(x): y");
    const { stdout } = check([], { LC_ALL: "C" });
    expect(stdout).toContain("WARN  1 added lines over 100 columns:");
  });

  test("a process that names the worktree", () => {
    box.commit("wt", "(x): y");
    const long = "z".repeat(200);
    const processes = [1, 2, 3, 4, 5, 6, 7].map((number) => {
      const name = number === 1 ? "grep" : `task${number}`;
      const place = `${box.case}/wt/${name}/${long}`;

      return Bun.spawn(["/bin/sh", "-c", "read x", place], { stdin: "pipe" });
    });

    try {
      const now = check();
      expect(now.stdout).toContain("FAIL  processes that name the worktree:");
      expect(now.stdout.match(/^ {8} *\d+ .*$/gm)?.length).toBe(5);
    } finally {
      processes.forEach((child) => child.kill());
    }
  });
});

describe("check-branch --pr", () => {
  beforeEach(() => box.commit("wt", "(x): y"));

  function pull(json: unknown, ...more: string[]) {
    box.answers({ "pr view 5": [{ json }] });

    return check(["--pr", "5", ...more]);
  }

  test("a good pull request", () => {
    expect(pull(PR).code).toBe(0);
    const now = pull(PR, "--repo", "a/b");
    expect(now.files["gh/calls"]).toContain('"--repo","a/b","--json"');
  });

  test("no answer", () => {
    box.answers({ "pr view 5": [{ json: PR, code: 1, stderr: "no\n" }] });
    expect(check(["--pr", "5"]).stdout).toContain("FAIL  cannot read PR 5");
  });

  test("a title, a head and a body that are not correct", () => {
    const body = "Approved per the brief, approved. The brief: the owner"
      + " asked\r\nTHE USER WANTED it, a follow-up from x, Turned it down,\n"
      + "generated with x, Co-Authored-By: y, disapproved, per the brief";
    const now = pull({ title: `${PR.title}x`, headRefName: "claude/x", body });
    expect(now.stdout).toContain("PR title has 61 characters (60 at most)");
    expect(now.stdout).toContain("PR head 'claude/x' has the claude/ prefix");
    expect(now.stdout).toContain("PR body has: ");
    expect(now.stdout).toContain("PR body lacks <summary>Files</summary>");
  });
});
