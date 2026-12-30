import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { Sandbox } from "./support.ts";

const box = new Sandbox();
beforeEach(() => box.reset());
afterAll(() => box.remove());

const STATUS = [
  "A\tnew.ts",
  "M\tsrc/a b.ts",
  "R100\told.ts\tmoved.ts",
  "R087\ta\tb\tc",
  "D\tgone.ts",
  "AM\tboth.ts",
  "C75\tfrom\tto",
  "T\ttype.ts",
  'M\t"q\\303\\251.ts"',
  "A",
  "D\t",
  'A\t"n\\tl.md"',
].join("\n");

const latin = Buffer.from("A\tcaf\xe9.ts\nM\tcr.ts\r\nA\tn\0ul\n", "latin1");

describe("files-block.ts", () => {
  test.each<[string, string | Buffer]>([
    ["no input", ""],
    ["each status", STATUS],
    ["bytes that are not UTF-8, CR and NUL", latin],
  ])("%s", (_, input) => {
    const now = box.check("files-block.ts", { input });
    expect(now.code).toBe(0);
  });
});
