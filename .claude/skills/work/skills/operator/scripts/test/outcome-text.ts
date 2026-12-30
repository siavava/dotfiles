const MINUTE = 60_000;

/**
 * The text to store for the output of a script. `raw` has one character for
 * each byte. The result is UTF-8 text where the bytes permit it. A control
 * character becomes its code.
 */
export function readable(raw: string): string {
  return decode(raw).replace(
    /[\0-\x08\x0b-\x1f\x7f-\xa0\u2000-\u200f\u2028\u2029]/g,
    (character) => {
      const code = character.charCodeAt(0).toString(16).toUpperCase();

      return `<U+${code.padStart(4, "0")}>`;
    },
  );
}

function decode(raw: string): string {
  const bytes = Buffer.from(raw, "latin1");

  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })
      .decode(bytes);
  } catch {
    return `<not UTF-8>${raw}`;
  }
}

/**
 * The files that differ between two moments. An absent file is null. The
 * counters of the stand-in gh are not here, because gh/calls has each call.
 */
export function changes(
  before: Record<string, string>,
  after: Record<string, string>,
  text: (raw: string) => string,
): Record<string, string | null> {
  const names = Object.keys({ ...before, ...after })
    .filter((name) => before[name] !== after[name])
    .filter((name) => !name.startsWith("gh/used-"))
    .sort();

  return Object.fromEntries(names.map((name) => {
    const now = after[name];

    return [name, now === undefined ? null : text(now)];
  }));
}

/** Each minute of a time span, as the ledger writes it: UTC, to the minute. */
export function minutesBetween(start: number, end: number): string[] {
  const minutes: string[] = [];

  for (
    let time = Math.floor(start / MINUTE) * MINUTE;
    time <= end;
    time += MINUTE
  ) {
    const text = new Date(time).toISOString();
    minutes.push(text.slice(0, 16).replace("T", " "));
  }

  return minutes;
}

/** Replaces the time of a run. A time from the fixture stays. */
export function markTime(text: string, minute: string): string {
  return text.replaceAll(minute, "<time>");
}

/** The whole seconds from a stamp to a time. */
export function secondsFrom(stamp: string, time: number): number {
  return Math.trunc((time - Date.parse(stamp)) / 1000);
}
