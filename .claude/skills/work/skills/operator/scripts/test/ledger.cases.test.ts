import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { Sandbox } from "./support.ts";

const box = new Sandbox();
beforeEach(() => box.reset());
afterAll(() => box.remove());

const FILE = "OPERATOR.md";
const HEAD = "| Session | Task | Repo | Branch | State | PR "
  + "| Last report (UTC) | Next |\n|---|---|---|---|---|---|---|---|\n";

const FONTS = "| fonts (local_1) | the fonts | web/a | fonts | working | — "
  + "| 2026-01-01 10:00 | user |";

const LEDGER = `# Operator ledger #22

${HEAD}${FONTS}
| menu | short row |
|| pipes at the ends | r | b | DONE | 4 | x | y | one too many ||

A line that no part owns.

## Log

- 2026-01-01 10:00 fonts: started
`;

function check(...args: string[]) {
  return box.check("ledger.ts", { args: [FILE, ...args] });
}

describe("ledger.ts", () => {
  test("a file without a command prints the usage", () => {
    expect(check().code).toBe(1);
  });

  test("init with a label", () => {
    expect(check("init", "#22").code).toBe(0);
  });

  test("init in a new folder prints the short path", () => {
    const args = [".//notes/./deep//L.md", "init"];
    const now = box.check("ledger.ts", { args });
    expect(now.stdout).toBe("notes/deep/L.md\n");
  });

  test("init refuses a file that exists", () => {
    box.write(FILE, LEDGER);
    expect(check("init").code).toBe(1);
  });

  test("a command without a ledger", () => {
    expect(check("set", "x").code).toBe(1);
  });

  test.each<[string, string[]]>([
    [
      "a new row, with text that is safe for a cell",
      ["set", "new", "task=a | b", "repo=  x   y ", "branch="],
    ],
    [
      "a new row with a session id",
      ["set", "new", "id=local_9", "state=PR open", "pr=12", "next=user"],
    ],
    ["a new state sets the time", ["set", "fonts", "state=DONE"]],
    ["the same state keeps the time", ["set", "fonts", "state=working"]],
    ["a given time stays", ["set", "fonts", "state=DONE", "at=noon"]],
    [
      "the last value of a key counts",
      ["set", "fonts", "id=local_2", "task=a=b=c", "task=last one"],
    ],
    [
      "a log line and a worktree",
      ["set", "menu", "log=  two   words | bar", "wt=/a/b c"],
    ],
    ["log joins its words", ["log", "one", "two  three"]],
    ["show prints the table", ["show"]],
  ])("%s", (_, args) => {
    box.write(FILE, LEDGER);
    box.write("worktrees.tsv", "z\t/z\n10\t/ten\n2\t/two\tmore\nno tab\n");
    expect(check(...args).code).toBe(0);
  });

  test.each<[string, string[]]>([
    ["set without a handle", ["set"]],
    ["another command", ["what", "now"]],
    ["the key of the handle", ["set", "x", "session=y"]],
    ["a word without a key", ["set", "x", "plain"]],
    ["another key", ["set", "x", "color=red"]],
    ["another state", ["set", "x", "state=lost"]],
  ])("%s is refused", (_, args) => {
    box.write(FILE, LEDGER);
    expect(check(...args).code).toBe(1);
  });

  test("a ledger with other line ends", () => {
    box.write(FILE, LEDGER.replaceAll("\n", "\r\n") + "- a\x85- b\u2028# T");
    expect(check("set", "menu", "task=x").code).toBe(0);
  });

  test("a handle with a pipe and brackets keeps one row", () => {
    box.write(FILE, LEDGER);
    const handle = "a|b (new)";
    check("set", handle, "task=one");
    check("set", handle, "id=local_7|8", "wt=/w");
    const { stdout, files } = check("set", handle, "task=two", "pr=3");
    expect(stdout).toStartWith("| a\\|b (new) (local_7\\|8) | two | ");
    expect(files[FILE]?.match(/^\| a/gm)?.length).toBe(1);
    expect(files["worktrees.tsv"]).toBe(`${handle}\t/w\n`);
  });

  test("stalls without an active session", () => {
    box.write(FILE, LEDGER.replace("working", "PR open"));
    expect(check("stalls").stdout).toBe("no stall\n");
  });

  test("stalls names only the sessions to look at", () => {
    const hourAgo = at(3600);
    const call = [{ type: "tool_use", id: "1", name: "Bash" }];
    const paths: Record<string, string> = {
      idle: event(hourAgo, []),
      fresh: event(at(20), []),
      waits: event(hourAgo, call),
      quick: event(at(30), call),
      broken: "null\n",
      done: event(hourAgo, []),
    };

    const rows = [...Object.keys(paths), "none", "nowt", "nopath"]
      .map((name) => [name, "t", "r", "b", stateOf(name), "—", "—", "—"])
      .map((cells) => `| ${cells.join(" | ")} |\n`);
    box.write(FILE, `# T\n\n${HEAD}${rows.join("")}`);

    for (const [name, text] of Object.entries(paths)) {
      box.write(`../home/.claude/projects/-wt-${name}/a.jsonl`, text);
    }

    const pairs = [...Object.keys(paths), "none"]
      .map((name) => `${name}\t/wt/${name}\n`);
    box.write("worktrees.tsv", `${pairs.join("")}nopath\t\n`);

    const args = [FILE, "stalls"];
    const { stdout } = box.checkAges(
      "ledger.ts",
      { args },
      [hourAgo, hourAgo],
    );
    expect(stdout.replace(/ \d+s/g, " <age>")).toBe(
      "idle: idle <age>\nwaits: PENDING Bash <age>\n"
        + "broken: the transcript is not readable\nnone: no transcript\n"
        + "nowt: no worktree path\nnopath: no worktree path\n",
    );
  });
});

function stateOf(name: string): string {
  return name === "done" ? "DONE" : name === "fresh" ? "starting" : "working";
}

function at(age: number): string {
  return new Date(Date.now() - age * 1000 - 200).toISOString();
}

function event(timestamp: string, content: unknown[]): string {
  const message = { content };

  return `${JSON.stringify({ type: "user", timestamp, message })}\n`;
}
