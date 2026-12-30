import { basename } from "node:path";

/** Ends a script with an exit code and, if there is one, a line on stderr. */
export class Stop extends Error {
  readonly code: number;

  constructor(code: number, message = "") {
    super(message);
    this.code = code;
  }
}

/** Runs the body of a script and turns an error into its exit code. */
export function runScript(main: (args: string[]) => number): void {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    process.exitCode = report(error);
  }
}

function report(error: unknown): number {
  if (error instanceof Stop) {
    if (error.message !== "") {
      console.error(error.message);
    }

    return error.code;
  }

  const text = error instanceof Error ? error.message : String(error);
  console.error(`${scriptName()}: ${text}`);

  return 1;
}

/** The file name of the script that runs, for its messages. */
export function scriptName(): string {
  return basename(process.argv[1] ?? "script");
}
