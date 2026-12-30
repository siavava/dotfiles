import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { plainPath, splitLines, strip, words } from "./ledger-text.ts";
import { Stop } from "./stop.ts";

const HEAD = "| Session | Task | Repo | Branch | State | PR "
  + "| Last report (UTC) | Next |";
const RULE = "|---|---|---|---|---|---|---|---|";

/** The text of a cell without a value. */
const NONE = "—";

export const COLUMNS = [
  "session",
  "task",
  "repo",
  "branch",
  "state",
  "pr",
  "at",
  "next",
] as const;

export type Column = (typeof COLUMNS)[number];
export type Row = Record<Column, string>;

/** The time in UTC, as the ledger shows it. */
export function utcMinute(): string {
  return new Date().toISOString().slice(0, 16).replace("T", " ");
}

/** Makes a value safe for a table cell. */
export function cellText(value: string): string {
  return words(value.replaceAll("|", "/")).join(" ") || NONE;
}

/**
 * Makes the session cell: "<handle>" or "<handle> (<session id>)". A handle that
 * ends like an id gets an empty id part, so `handleOf` finds it again.
 */
export function sessionCell(handle: string, id?: string): string {
  if (id !== undefined) {
    return `${handle} (${id})`;
  }

  return handleOf(handle) === handle ? handle : `${handle} (${NONE})`;
}

/** The handle in a session cell. The last "(…)" is the id. */
export function handleOf(cell: string): string {
  const start = cell.endsWith(")") ? cell.lastIndexOf(" (") : -1;

  return start < 0 ? cell : strip(cell.slice(0, start));
}

/** Makes a row from its cells, with "—" for each absent one. */
export function rowOf(cells: string[]): Row {
  const [session, task, repo, branch, state, pr, at, next] = cells;

  return {
    session: session ?? NONE,
    task: task ?? NONE,
    repo: repo ?? NONE,
    branch: branch ?? NONE,
    state: state ?? NONE,
    pr: pr ?? NONE,
    at: at ?? NONE,
    next: next ?? NONE,
  };
}

export function rowText(row: Row): string {
  const cells = COLUMNS.map((column) => row[column].replaceAll("|", "\\|"));

  return `| ${cells.join(" | ")} |`;
}

/** The cells of a table line. A "|" after a backslash is part of a cell. */
function cellsOf(line: string): string[] {
  return line
    .replace(/^\|+|(?<!\\)\|+$/g, "")
    .split(/(?<!\\)\|/)
    .map((cell) => strip(cell).replaceAll("\\|", "|"));
}

/** The operator's ledger file: a title, a table of sessions and a log. */
export class Ledger {
  readonly path: string;
  title = "# Operator ledger";
  rows: Row[] = [];
  log: string[] = [];

  constructor(path: string) {
    this.path = plainPath(path);
  }

  exists(): boolean {
    return existsSync(this.path);
  }

  read(): void {
    if (!this.exists()) {
      throw new Stop(1, `no ledger at ${this.path}: run init first`);
    }

    for (const line of splitLines(readFileSync(this.path, "utf8"))) {
      this.readLine(line);
    }
  }

  private readLine(line: string): void {
    if (line.startsWith("# ")) {
      this.title = line;
    } else if (line.startsWith("|") && line !== HEAD && line !== RULE) {
      this.rows.push(rowOf(cellsOf(line)));
    } else if (line.startsWith("- ")) {
      this.log.push(line);
    }
  }

  table(): string {
    return [HEAD, RULE, ...this.rows.map(rowText)].join("\n");
  }

  write(): void {
    const lines = [
      this.title,
      "",
      this.table(),
      "",
      "## Log",
      "",
      ...this.log,
    ];

    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(this.path, `${lines.join("\n")}\n`);
  }

  find(handle: string): Row | undefined {
    return this.rows.find((row) => handleOf(row.session) === handle);
  }

  /** Adds a log line with the time, and returns it. */
  addLog(text: string): string {
    const line = `- ${utcMinute()} ${words(text).join(" ")}`;
    this.log.push(line);

    return line;
  }

  /** The worktree path of each handle, from the file beside the ledger. */
  worktrees(): Map<string, string> {
    const paths = new Map<string, string>();

    if (!existsSync(this.sidecar())) {
      return paths;
    }

    for (const line of splitLines(readFileSync(this.sidecar(), "utf8"))) {
      const tab = line.indexOf("\t");

      if (tab >= 0) {
        paths.set(line.slice(0, tab), line.slice(tab + 1));
      }
    }

    return paths;
  }

  setWorktree(handle: string, path: string): void {
    const paths = this.worktrees().set(handle, path);
    const lines = [...paths].map((pair) => pair.join("\t"));

    writeFileSync(this.sidecar(), `${lines.join("\n")}\n`);
  }

  private sidecar(): string {
    return join(dirname(this.path), "worktrees.tsv");
  }
}
