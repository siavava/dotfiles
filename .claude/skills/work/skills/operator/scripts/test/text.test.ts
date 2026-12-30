import { afterEach, describe, expect, test } from "bun:test";
import { plainPath, strip, words } from "../lib/ledger-text.ts";
import { compareText, sortUnique, textLength } from "../lib/locale.ts";
import { canonicalPath, relativePath } from "../lib/paths.ts";

const before = process.env.LC_ALL;

afterEach(() => {
  process.env.LC_ALL = before ?? "";
});

test("whitespace in a ledger has more characters than in JavaScript", () => {
  expect(strip("\x1c\u3000 a b\x85\n")).toBe("a b");
  expect(strip("\ufeffa")).toBe("\ufeffa");
  expect(words("  a\u00a0 b\t\n")).toEqual(["a", "b"]);
});

test.each([
  ["a/../b", "a/../b"],
  ["//a/b", "//a/b"],
])("the plain path of %j is %j", (path, plain) => {
  expect(plainPath(path)).toBe(plain);
});

test("nothing is above the root folder", () => {
  expect(canonicalPath("/../../a/./b//")).toBe("/a/b");
});

test.each([
  ["b.md", "a/c", "../../b.md"],
  ["/x/b.md", "/y", "../x/b.md"],
  ["a/b.md", "a/../c", "../a/b.md"],
])("the path of %j from %j is %j", (path, base, relative) => {
  expect(relativePath(path, base, "/work")).toBe(relative);
});

test.each(["en_US.UTF-8", "C"])("a length counts characters in %s", (name) => {
  process.env.LC_ALL = name;
  expect(textLength("a\u00e9\u{1f600}")).toBe(3);
});

describe("order", () => {
  test("in a UTF-8 locale", () => {
    process.env.LC_ALL = "en_US.UTF-8";
    expect(compareText("a", "B")).toBeLessThan(0);
  });

  test("in the C locale", () => {
    process.env.LC_ALL = "C";
    expect(sortUnique(["b", "a", "B", "a"])).toEqual(["B", "a", "b"]);
  });
});
