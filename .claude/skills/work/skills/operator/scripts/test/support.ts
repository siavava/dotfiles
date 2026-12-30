import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { expect } from "bun:test";
import type { Answers } from "./fake-gh.ts";
import {
  changes,
  markTime,
  minutesBetween,
  readable,
  secondsFrom,
} from "./outcome-text.ts";

const SCRIPTS = join(import.meta.dir, "..");

const AGE = /-?\d+s$/gm;

export interface Outcome {
  code: number | null;
  stdout: string;
  stderr: string;
  /** The text of each file below the case folder, without .git. */
  files: Record<string, string>;
}

export interface CommandOptions {
  args?: string[];
  env?: Record<string, string>;
  input?: string | Buffer;
  /** The working folder, from the case folder. */
  cwd?: string;
}

/** A temporary folder with its own git configuration and a stand-in gh. */
export class Sandbox {
  readonly root = realpathSync(mkdtempSync(join(tmpdir(), "operator-test.")));
  /** The folder in which a script runs. */
  readonly case = join(this.root, "case");
  private readonly bin = join(this.root, "bin");
  private readonly clock = Date.UTC(2026, 0, 5) / 1000;

  constructor() {
    mkdirSync(this.bin);
    mkdirSync(join(this.root, "home"));
    mkdirSync(this.case);
    const stand = join(import.meta.dir, "fake-gh.ts");
    this.program("gh", `exec "${process.execPath}" "${stand}" "$@"`);
    this.configureGit();
  }

  /** Adds a program to the start of PATH, from the text of a sh script. */
  program(name: string, text: string): void {
    const path = join(this.bin, name);
    writeFileSync(path, `#!/bin/sh\n${text}\n`, { mode: 0o755 });
  }

  private configureGit(): void {
    const key = join(this.root, "key");
    spawnSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-f", key]);
    const signer = readFileSync(`${key}.pub`, "utf8");
    this.write("../signers", `tester@example.org ${signer}`);

    const settings = {
      "user.name": "Tester",
      "user.email": "tester@example.org",
      "init.defaultBranch": "main",
      "gpg.format": "ssh",
      "user.signingkey": key,
      "gpg.ssh.allowedSignersFile": join(this.root, "signers"),
      "commit.gpgsign": "true",
    };

    for (const [name, value] of Object.entries(settings)) {
      this.git(".", "config", "--global", name, value);
    }
  }

  env(more: Record<string, string> = {}): Record<string, string> {
    return {
      PATH: `${this.bin}:${process.env.PATH}`,
      HOME: join(this.root, "home"),
      TMPDIR: this.root,
      FAKE_GH: join(this.case, "gh"),
      GIT_CONFIG_GLOBAL: join(this.root, "gitconfig"),
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_AUTHOR_DATE: `${this.clock} +0000`,
      GIT_COMMITTER_DATE: `${this.clock} +0000`,
      POLL_SECONDS: "0",
      SETTLE_SECONDS: "0",
      ...more,
    };
  }

  /** Writes a file below the case folder. */
  write(path: string, text: string | Buffer): void {
    const full = join(this.case, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, text);
  }

  answers(answers: Answers): void {
    this.write("gh/answers.json", JSON.stringify(answers));
  }

  /** Runs git in a folder below the case folder, and must succeed. */
  git(folder: string, ...args: string[]): string {
    const result = spawnSync("git", args, {
      cwd: join(this.case, folder),
      env: this.env(),
      encoding: "utf8",
    });

    if (result.status !== 0) {
      throw new Error(`git ${args.join(" ")}: ${result.stderr}`);
    }

    return result.stdout.trim();
  }

  /** Makes a bare origin and a clone with one commit on main. */
  clone(path: string): void {
    const origin = join(this.case, `${path}.origin`);
    mkdirSync(join(this.case, path), { recursive: true });
    this.git(".", "init", "-q", "--bare", origin);
    this.git(path, "init", "-q");
    this.git(path, "remote", "add", "origin", origin);
    this.write(`${path}/README.md`, "start\n");
    this.commit(path, "(docs): start");
    this.git(path, "push", "-q", "origin", "main");
    this.git(path, "remote", "set-head", "origin", "main");
  }

  /** Commits all files. An evilalt commit has no signature. */
  commit(path: string, message: string, ...options: string[]): void {
    this.git(path, "add", "-A");
    this.git(path, ...options, "commit", "-q", "--allow-empty", "-m", message);
  }

  /** Starts a new case with an empty folder. */
  reset(): void {
    rmSync(this.case, { recursive: true, force: true });
    rmSync(join(this.root, "home"), { recursive: true, force: true });
    mkdirSync(this.case);
    mkdirSync(join(this.root, "home"));
    this.write("gh/calls", "");
  }

  private run(script: string, options: CommandOptions = {}): Outcome {
    const result = spawnSync(join(SCRIPTS, script), options.args ?? [], {
      cwd: join(this.case, options.cwd ?? "."),
      env: this.env(options.env),
      input: options.input ?? "",
      timeout: 60_000,
    });

    return {
      code: result.status,
      stdout: result.stdout.toString("latin1"),
      stderr: result.stderr.toString("latin1"),
      files: this.files(),
    };
  }

  /**
   * Runs a script and compares its outcome with the stored one, which has only
   * the files that the script changed. `mark` replaces a part of a text that
   * changes between runs.
   */
  check(
    script: string,
    options: CommandOptions = {},
    mark: (text: string) => string = (text) => text,
  ): Outcome {
    const before = this.files();
    const start = Date.now();
    const outcome = this.run(script, options);
    const minutes = minutesBetween(start, Date.now());

    const text = (raw: string) => {
      const marked = mark(raw).replaceAll(this.root, "<root>");

      return readable(minutes.reduce(markTime, marked));
    };

    expect({
      code: outcome.code,
      stdout: text(outcome.stdout),
      stderr: text(outcome.stderr),
      files: changes(before, outcome.files, text),
    }).toMatchSnapshot();

    return outcome;
  }

  /**
   * As `check`, for an output with ages. Each age in the output must be the
   * time from its stamp to the run of the script, in whole seconds.
   */
  checkAges(
    script: string,
    options: CommandOptions,
    stamps: string[],
  ): Outcome {
    const start = Date.now();
    const outcome = this.check(script, options, (text) => {
      return text.replace(AGE, "<age>");
    });
    const end = Date.now();

    const ages = outcome.stdout.match(AGE) ?? [];
    expect(ages.length).toBe(stamps.length);

    for (const [index, stamp] of stamps.entries()) {
      const age = Number.parseInt(ages[index] ?? "");
      expect(age).toBeGreaterThanOrEqual(secondsFrom(stamp, start));
      expect(age).toBeLessThanOrEqual(secondsFrom(stamp, end));
    }

    return outcome;
  }

  private files(): Record<string, string> {
    const found: Record<string, string> = {};
    const entries = readdirSync(this.case, {
      recursive: true,
      withFileTypes: true,
    });

    for (const entry of entries.filter((item) => item.isFile())) {
      const path = join(entry.parentPath, entry.name);
      const name = relative(this.case, path);

      if (!/(^|\/)(\.git|[^/]*\.origin)\//.test(name)) {
        found[name] = readText(path);
      }
    }

    return found;
  }

  remove(): void {
    rmSync(this.root, { recursive: true, force: true });
  }
}

/** The bytes of a file, or a mark for a file that has no read permission. */
function readText(path: string): string {
  try {
    return readFileSync(path, "latin1");
  } catch {
    return "<not readable>";
  }
}
