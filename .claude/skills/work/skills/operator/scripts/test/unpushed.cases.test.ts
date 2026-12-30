import { chmodSync, symlinkSync } from "node:fs";
import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { Sandbox } from "./support.ts";

const box = new Sandbox();
beforeEach(() => box.reset());
afterAll(() => box.remove());

function check(args = ["wt"], env = {}) {
  return box.check("unpushed.ts", { args, env });
}

/** Makes one checkout for each state that the script tells apart. */
function makeCheckouts(): void {
  box.clone("wt/clean/platform");
  box.clone("wt/ahead/platform");
  box.git("wt/ahead/platform", "switch", "-qc", "task");
  box.commit("wt/ahead/platform", "(x): one");
  box.clone("wt/tracked/server");
  box.git("wt/tracked/server", "push", "-qu", "origin", "main");
  box.clone("wt/unpushed/core");
  box.git("wt/unpushed/core", "push", "-qu", "origin", "main");
  box.commit("wt/unpushed/core", "(x): one");
  box.commit("wt/unpushed/core", "(x): two");
  box.clone("wt/pushed/cli");
  box.git("wt/pushed/cli", "switch", "-qc", "task");
  box.commit("wt/pushed/cli", "(x): one");
  box.git("wt/pushed/cli", "push", "-qu", "origin", "task");
  box.clone("wt/dirty/docs");
  box.write("wt/dirty/docs/new file", "x");
  box.write("wt/dirty/docs/README.md", "x");
  box.git("wt/ahead/platform", "worktree", "add", "-q", "../../Tree/mac");
  box.write("wt/Tree/mac/new", "x");
}

function makeDirty(...paths: string[]): void {
  for (const path of paths) {
    box.clone(path);
    box.write(`${path}/new`, "x");
  }
}

/** The path at the start of each line. */
function paths(stdout: string): string[] {
  return stdout.trimEnd().split("\n").map((line) => line.split(" ")[0] ?? "");
}

describe("unpushed.ts", () => {
  test("needs a folder", () => {
    expect(check([]).code).toBe(1);
  });

  test("an absent and an empty folder", () => {
    const absent = check(["none"]);
    expect(absent.stdout).toBe(". FAULT No such file or directory\n");
    expect(absent.code).toBe(1);
    box.write("wt/file", "x");
    box.write("wt/plain/platform/x", "x");
    expect(check().stdout).toBe("");
  });

  test("each state, in the order of the locale", () => {
    makeCheckouts();
    const root = `${box.case}/wt`;
    const { code, stdout } = check([root], { LC_ALL: "en_US.UTF-8" });
    expect(code).toBe(0);
    expect(stdout.split("\n")).toEqual([
      "ahead/platform task ahead-of-main=1 unpushed=- dirty=0",
      "dirty/docs main ahead-of-main=0 unpushed=- dirty=2",
      "Tree/mac mac ahead-of-main=1 unpushed=- dirty=1",
      "unpushed/core main ahead-of-main=2 unpushed=2 dirty=0",
      "",
    ]);
  });

  test("a relative root finds each checkout", () => {
    makeDirty("wt/a/core", "wt/b/core");
    expect(check(["wt/"]).stdout).toBe(
      "a/core main ahead-of-main=0 unpushed=- dirty=1\n"
        + "b/core main ahead-of-main=0 unpushed=- dirty=1\n",
    );
  });

  test("the root, a checkout below it, and nested ones with any name", () => {
    box.clone("wt");
    const ignored = "direct\n.hidden\nnode_modules\n*.origin\n";
    box.write("wt/.git/info/exclude", ignored);
    box.write("wt/new", "x");
    makeDirty("wt/direct", "wt/direct/.hidden/3/4/5/six", "wt/node_modules/a");
    expect(paths(check().stdout)).toEqual([
      ".",
      "direct",
      "direct/.hidden/3/4/5/six",
    ]);
  });

  test("a linked worktree in a clean checkout", () => {
    box.clone("main");
    box.git("main", "worktree", "add", "-q", "../wt/session");
    box.git("main", "worktree", "add", "-q", "../wt/session/any");
    box.write("main/.git/info/exclude", "any\n");
    box.write("wt/session/any/new", "x");
    expect(paths(check().stdout)).toEqual(["session/any"]);
  });

  test("a folder and a checkout that cannot be read are faults", () => {
    // The case folder must stay readable for the check of its files.
    box.write("../out/closed/core/.git", "x");
    box.clone("../out/session");
    box.write("../out/session/.git/info/exclude", "empty\n");
    box.write("../out/session/empty/.git/x", "x");
    box.clone("../out/status");
    box.write("../out/status/.git/index", "broken");
    box.clone("../out/offline");
    box.git("../out/offline", "remote", "set-url", "origin", "/none");
    const closed = `${box.root}/out/closed`;
    chmodSync(closed, 0);

    try {
      const { code, stdout } = check(["../out"]);
      expect(code).toBe(1);
      expect(stdout.split("\n")).toEqual([
        "closed FAULT Permission denied",
        "offline FAULT origin gave no answer to a fetch",
        "session/empty FAULT git cannot read this checkout",
        "status FAULT git status failed with exit code 128",
        "",
      ]);
      expect(paths(check(["../out", "other"]).stdout)).toEqual(["closed"]);
    } finally {
      chmodSync(closed, 0o755);
    }
  });

  test("an upstream that is a local branch does not count", () => {
    box.clone("wt/a");
    box.commit("wt/a", "(x): one");
    box.git("wt/a", "switch", "-qc", "task", "--track", "main");
    expect(check().stdout).toBe(
      "a task ahead-of-main=1 unpushed=- dirty=0\n",
    );
  });

  test("with names, only checkouts with these names count", () => {
    makeDirty("wt/a/other", "wt/a/docs");
    expect(check([`${box.case}/wt/`, "none", "other"]).stdout).toBe(
      "a/other main ahead-of-main=0 unpushed=- dirty=1\n",
    );
  });

  test("other default branch, lost upstream, no origin, no commit", () => {
    box.clone("wt/a/core");
    box.commit("wt/a/core", "(x): on trunk");
    box.git("wt/a/core", "push", "-q", "origin", "main:trunk");
    box.git("wt/a/core", "remote", "set-head", "origin", "trunk");
    box.commit("wt/a/core", "(x): one");
    box.clone("wt/b/core");
    box.git("wt/b/core", "remote", "set-head", "origin", "-d");
    box.clone("wt/c/core");
    box.git("wt/c/core", "switch", "-qc", "gone");
    box.git("wt/c/core", "push", "-qu", "origin", "gone");
    box.git("wt/c/core", "update-ref", "-d", "refs/remotes/origin/gone");
    box.git("wt/c/core.origin", "branch", "-D", "gone");
    box.write("wt/d/core/x", "x");
    box.git("wt/d/core", "init", "-q");
    box.write("wt/e/core/.git", "gitdir: /none\n");
    box.clone("wt/f/core");
    box.git("wt/f/core", "checkout", "-q", "--detach");
    box.commit("wt/f/core", "(x): one");
    const { stdout } = check([`${box.case}/wt`]);
    expect(stdout).toContain("a/core main ahead-of-main=1");
    expect(stdout).toContain("f/core HEAD ahead-of-main=1");
  });

  test("a folder of worktrees with a link and a hidden folder", () => {
    box.clone("real/core");
    box.write("real/core/x", "x");
    box.write("wt/.keep", "");
    symlinkSync("../real", `${box.case}/wt/link`);
    symlinkSync("../real", `${box.case}/wt/.hidden`);
    symlinkSync("none", `${box.case}/wt/broken`);
    const { stdout } = check([`${box.case}/wt`]);
    // Both links lead to one checkout, which counts one time.
    expect(paths(stdout)).toEqual([".hidden/core"]);
  });
});
