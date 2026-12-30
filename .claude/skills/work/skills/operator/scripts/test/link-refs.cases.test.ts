import { chmodSync } from "node:fs";
import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { Sandbox } from "./support.ts";

const box = new Sandbox();
beforeEach(() => box.reset());
afterAll(() => box.remove());

const TEXT = `Read \`evals.md\` and \`evals.md\`, not [\`evals.md\`](x) or
\`evals.md\`](x), \`none.md\`, \`design/cli/README.md\`, \`design/none.md\`,
\`cli/README.md\`, \`./evals.md\`, \`../up.md\`, \`cli/../evals.md\`,
\`folder.md\`, \`cli//README.md\`, \`cli/./README.md\`, \`design/evals.md\`,
\`\`evals.md\`\`, \`evals.md\`\`evals.md\`, [\`evals.md\`], (\`evals.md\`)[x].
  \`\`\`ts
\`evals.md\`
~~~
\`evals.md\` is outside: any fence mark changes the state
\`\`\`
\`evals.md\`
~~~
\`evals.md\`
`;

beforeEach(() => {
  box.write("repo/evals.md", "x\n");
  box.write("repo/up.md", "x\n");
  box.write("repo/design/evals.md", "x\n");
  box.write("repo/cli/README.md", "x\n");
  box.write("repo/folder.md/x", "x\n");
  box.write("repo/sub/deep/evals.md", "x\n");
  box.write("repo/sub/deep/ref.md", TEXT);
  box.write("repo/ref.md", TEXT);
});

function check(args: string[], cwd = ".") {
  return box.check("link-refs.ts", { args, cwd });
}

describe("link-refs.ts", () => {
  test("two files, from the folder above the root", () => {
    const { stdout } = check(["repo", "repo/ref.md", "repo/sub/deep/ref.md"]);
    expect(stdout).toBe("repo/ref.md: 14\nrepo/sub/deep/ref.md: 10\n");
  });

  test("a root above the working folder", () => {
    const now = check(["../..", "../deep/ref.md"], "repo/sub/deep");
    expect(now.stdout).toMatch(/: \d+\n$/);
  });

  test("absolute paths", () => {
    const root = `${box.case}/repo`;
    const { stdout } = check([root, `${root}/sub/../ref.md`]);
    expect(stdout).toMatch(/: \d+\n$/);
  });

  test("file names and text that are not ASCII", () => {
    box.write("caf\u00e9/evals.md", "x\n");
    box.write("caf\u00e9/cli/README.md", "x\n");
    box.write("sub/ref.md", TEXT);
    check(["caf\u00e9", "sub/ref.md"]);
    box.write("repo/ref.md", Buffer.from("\xe9 `evals.md` \xff\n", "latin1"));
    expect(check(["repo", "repo/ref.md"]).stdout).toBe("repo/ref.md: 1\n");
  });

  test.each([
    ["CRLF, no newline at the end", "```\r\n`evals.md`\r\n```\r\n`evals.md`"],
    ["no reference", "text\n"],
    ["a no-break space before a fence", "\u00a0```\n`evals.md`\n"],
  ])("%s", (_, text) => {
    box.write("repo/ref.md", text);
    expect(check(["repo", "repo/ref.md"]).code).toBe(0);
  });

  test("a folder, and no arguments", () => {
    expect(check(["repo", "repo/sub"]).code).toBe(0);
    expect(check([]).code).toBe(255);
    expect(check(["0", "repo/ref.md"]).code).toBe(255);
  });

  test("an absent file stops after the files before it", () => {
    const now = check(["repo", "repo/ref.md", "none.md", "repo/evals.md"]);
    expect(now.code).toBe(2);
    expect(now.stdout).toContain("repo/ref.md: ");
    expect(now.stderr).toBe("none.md: No such file or directory\n");
  });

  test.each([
    ["write", 0o444],
    ["read", 0o000],
  ])("a file without %s permission", (_, mode) => {
    chmodSync(`${box.case}/repo/ref.md`, mode);
    const args = ["repo", "repo/ref.md"];
    const now = check(args);
    expect(now.stderr).toBe("repo/ref.md: Permission denied\n");
  });
});
