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

/** Returns a plain whole number, or stops. An expression is not a number. */
export function wholeNumber(text: string, name: string): number {
  const number = /^[0-9]+$/.test(text) ? Number(text) : Number.NaN;

  if (!Number.isSafeInteger(number)) {
    throw new Stop(1, `${name}: '${text}' is not a whole number`);
  }

  return number;
}

/** Returns a variable that holds a whole number, or the default. */
export function numberSetting(name: string, fallback: number): number {
  return wholeNumber(setting(name, String(fallback)), name);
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
