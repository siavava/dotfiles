import { expect, spyOn, test } from "bun:test";
import { run } from "../lib/spawn.ts";

test("stdin is empty and prompts are off", () => {
  expect(run("cat", []).text).toBe("");
  const code = "console.log(process.env.GIT_TERMINAL_PROMPT, "
    + "process.env.GH_PROMPT_DISABLED); process.exit(5)";
  expect(run(process.execPath, ["-e", code])).toEqual({ code: 5, text: "0 1" });
});

test("a time limit ends a program with the code 124", () => {
  const start = Date.now();
  expect(run("sleep", ["20"], { limit: 100 }).code).toBe(124);
  expect(Date.now() - start).toBeLessThan(5000);
});

test("an absent program has the code 127", () => {
  const error = spyOn(console, "error").mockImplementation(() => {});
  expect(run("no-such-program", []).code).toBe(127);
  expect(error.mock.calls[0]?.[0]).toEndWith(": command not found");
  error.mockRestore();
});
