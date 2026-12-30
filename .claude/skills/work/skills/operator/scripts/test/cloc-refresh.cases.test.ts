import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { Sandbox } from "./support.ts";

const box = new Sandbox();
beforeEach(() => box.reset());
afterAll(() => box.remove());

function check(args: string[]) {
  return box.check("cloc-refresh.ts", { args });
}

describe("cloc-refresh.ts", () => {
  test.each([
    ["no name", ["repo"]],
    ["an absent checkout", ["none", "name"]],
  ])("%s is refused", (_, args) => {
    expect(check(args).code).toBe(1);
  });

  test("the arguments and the output of cloc", () => {
    box.program("cloc", 'pwd; printf "%s\\n" "$@"; echo warn >&2');
    box.write("repo/.cloc", "old text that is longer than the new text\n");
    const now = check(["repo", "a b"]);
    expect(now.stdout).toBe("wrote a b/.cloc\n");
    expect(now.stderr).toBe("warn\n");
    expect(now.files["repo/.cloc"]).toContain("--not-match-f=^(bun\\.lock|");
  });

  test("the exit code of cloc", () => {
    box.program("cloc", "echo half; exit 7");
    box.write("repo/x", "");
    const now = check(["repo", "name"]);
    expect([now.code, now.stdout]).toEqual([7, ""]);
    expect(now.files["repo/.cloc"]).toContain("half");
  });
});
