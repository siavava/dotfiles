import { constants } from "node:os";

const TEXTS: Record<string, string> = {
  EACCES: "Permission denied",
  EISDIR: "Is a directory",
  ENOENT: "No such file or directory",
  ENOTDIR: "Not a directory",
  EPERM: "Operation not permitted",
  EROFS: "Read-only file system",
};

/** The name of a system error, such as ENOENT, or an empty text. */
export function errorName(error: unknown): string {
  const known = error instanceof Error && "code" in error;

  return known ? String(error.code) : "";
}

/** The text that the system gives for an error. */
export function errorText(error: unknown): string {
  return TEXTS[errorName(error)] ?? String(error);
}

/** The number of a system error, or 1 for an error without one. */
export function errorNumber(error: unknown): number {
  const numbers: Record<string, number> = constants.errno;

  return numbers[errorName(error)] ?? 1;
}
