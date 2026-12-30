import { scriptName, Stop } from "./stop.ts";
import { errorText } from "./system-error.ts";

/**
 * Returns a value that the caller must give. An empty value counts as absent.
 * `name` is the position of the argument or the name of the variable.
 */
export function required(
  value: string | undefined,
  name: string,
  message: string,
): string {
  if (value === undefined || value === "") {
    throw new Stop(1, `${scriptName()}: ${name}: ${message}`);
  }

  return value;
}

/** Returns an environment variable, or the default if it is empty. */
export function setting(name: string, fallback: string): string {
  return process.env[name] || fallback;
}

/** Changes the working folder, or stops with the exit code. */
export function enterFolder(folder: string, code: number): void {
  try {
    process.chdir(folder);
  } catch (error) {
    throw new Stop(
      code,
      `${scriptName()}: cd: ${folder}: ${errorText(error)}`,
    );
  }
}
