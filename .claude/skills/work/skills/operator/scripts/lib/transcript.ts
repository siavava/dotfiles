import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

type Fields = Record<string, unknown>;

/** The time of an event, or nothing if the event has none. */
type Stamp = string | undefined;

interface Call {
  tool: string;
  at: Stamp;
}

/** What a transcript shows: the calls without a result and the last time. */
export interface Activity {
  waiting: Call[];
  last: Stamp;
}

/**
 * Says whether the session of a worktree is parked, in one line:
 * "ok <age>s", "PENDING <tool> <age>s" or "no transcript".
 */
export function stallReport(worktree: string): string {
  const file = newestTranscript(transcriptFolder(worktree));

  if (file === undefined) {
    return "no transcript";
  }

  const { waiting, last } = readActivity(readFileSync(file, "utf8"));
  const call = waiting.at(-1);
  const now = Date.now();

  if (call) {
    return `PENDING ${call.tool} ${ageInSeconds(call.at, now)}s`;
  }

  return `ok ${ageInSeconds(last, now)}s`;
}

/** The folder in which the app keeps the transcripts of a worktree. */
function transcriptFolder(worktree: string): string {
  const name = worktree.replace(/[/.]/g, "-");

  return join(process.env.HOME ?? "", ".claude", "projects", name);
}

function newestTranscript(folder: string): string | undefined {
  const files = namesIn(folder)
    .filter((name) => name.endsWith(".jsonl") && !name.startsWith("."))
    .map((name) => join(folder, name))
    .map((path) => ({ path, time: changeTime(path) }));

  files.sort((left, right) => {
    if (left.time !== right.time) {
      return left.time > right.time ? -1 : 1;
    }

    return left.path < right.path ? -1 : 1;
  });

  return files[0]?.path;
}

function namesIn(folder: string): string[] {
  try {
    return readdirSync(folder);
  } catch {
    return [];
  }
}

function changeTime(path: string): bigint {
  const stats = statSync(path, { bigint: true, throwIfNoEntry: false });

  return stats?.mtimeNs ?? 0n;
}

/** Reads the events of a transcript, one JSON object in each line. */
function readActivity(text: string): Activity {
  const calls = new Map<unknown, Call>();
  let last: Stamp;

  for (const line of text.split(/\r\n|\r|\n/)) {
    const event = parse(line);

    if (event === undefined || !isTurn(event)) {
      continue;
    }

    const at = stampOf(event);
    last = at ?? last;
    readContent(event, at, calls);
  }

  return { waiting: [...calls.values()], last };
}

/** Returns nothing for a line that is not JSON, such as an unfinished one. */
function parse(line: string): Fields | undefined {
  let value: unknown;

  try {
    value = JSON.parse(line);
  } catch {
    return undefined;
  }

  return fieldsOf(value, "an event");
}

function fieldsOf(value: unknown, what: string): Fields {
  if (!isFields(value)) {
    throw new Error(`${what} of the transcript is not an object`);
  }

  return value;
}

function isFields(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isTurn(event: Fields): boolean {
  return event.type === "assistant" || event.type === "user";
}

function stampOf(event: Fields): Stamp {
  return event.timestamp ? String(event.timestamp) : undefined;
}

/** Adds each call of an event to `calls`, and removes each answered one. */
function readContent(
  event: Fields,
  at: Stamp,
  calls: Map<unknown, Call>,
): void {
  const message = fieldsOf(event.message ?? noMessage(event), "a message");
  const blocks = Array.isArray(message.content) ? message.content : [];

  for (const block of blocks.filter(isFields)) {
    if (block.type === "tool_use") {
      calls.set(block.id ?? null, { tool: String(block.name ?? "None"), at });
    } else if (block.type === "tool_result") {
      calls.delete(block.tool_use_id ?? null);
    }
  }
}

function noMessage(event: Fields): Fields | null {
  return "message" in event ? null : {};
}

/** The whole seconds from a time to now, or 0 without a time. */
export function ageInSeconds(at: Stamp, now: number): number {
  if (at === undefined) {
    return 0;
  }

  const time = /(Z|[+-]\d\d:?\d\d)$/.test(at) ? Date.parse(at) : Number.NaN;

  if (Number.isNaN(time)) {
    throw new Error(`not a time with a zone: ${at}`);
  }

  // The sum with 0 turns -0 into 0.
  return Math.trunc((now - time) / 1000) + 0;
}
