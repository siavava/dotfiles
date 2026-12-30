import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { Sandbox } from "./support.ts";

const box = new Sandbox();
beforeEach(() => box.reset());
afterAll(() => box.remove());

const HOUR = 3600;

function at(age: number): string {
  return new Date(Date.now() - age * 1000 - 200).toISOString();
}

function line(type: string, timestamp: unknown, content: unknown): string {
  return JSON.stringify({ type, timestamp, message: { content } });
}

const use = (id: string | null, name?: string) => {
  return { type: "tool_use", id, name };
};
const answer = (id: string | null) => {
  return { type: "tool_result", tool_use_id: id };
};

function transcript(name: string, ...lines: string[]): void {
  box.write(
    `../home/.claude/projects/-w-a-b/${name}`,
    `${lines.join("\n")}\n`,
  );
}

function check(...args: string[]) {
  return box.check("stall.ts", { args });
}

/** Expects one age in the output, which counts from the stamp. */
function checkAge(stamp: string): void {
  box.checkAges("stall.ts", { args: ["/w/a.b"] }, [stamp]);
}

describe("stall.ts", () => {
  test("needs a path", () => {
    expect(check().code).toBe(1);
  });

  test("no transcript", () => {
    expect(check("/w/a.b").stdout).toBe("no transcript\n");
  });

  test("an answered call", () => {
    const last = at(100);
    transcript(
      "a.jsonl",
      line("assistant", at(HOUR), [use("1", "Bash")]),
      line("user", last, [answer("1")]),
      line("system", at(5), []),
    );
    checkAge(last);
  });

  test("the last of two calls that wait", () => {
    const call = at(200);
    transcript(
      "a.jsonl",
      line("assistant", at(HOUR), [use("1", "Bash"), use("2", "Read")]),
      line("assistant", call, [use("3", "Agent"), "text", ["x"]]),
      line("assistant", at(100), [use("1", "Edit")]),
      line("user", at(5), [answer("9")]),
    );
    checkAge(call);
  });

  test("lines that are not events", () => {
    transcript("a.jsonl", "", "{not json", '{"type":"user"}', "");
    expect(check("/w/a.b").stdout).toBe("ok 0s\n");
  });

  test("a call without a name, an id or a time", () => {
    transcript("a.jsonl", line("assistant", undefined, [use(null)]));
    expect(check("/w/a.b").stdout).toBe("PENDING None 0s\n");
  });

  test("the newest file counts", async () => {
    transcript("b.jsonl", line("user", at(500), "x"));
    await Bun.sleep(20);
    const newest = at(100);
    transcript("a.jsonl", line("user", newest, "x"));
    await Bun.sleep(20);
    transcript("c.txt", "x");
    checkAge(newest);
  });

  test.each([
    ["an event", "null"],
    ["a message", '{"type":"user","message":null}'],
  ])("%s that is not an object is a fault", (_, text) => {
    transcript("a.jsonl", text);
    expect(check("/w/a.b").code).toBe(1);
  });
});
