/** Prints one line for each check and keeps the result of all checks. */
export class Report {
  failed = false;

  ok(text: string): void {
    console.log(`ok    ${text}`);
  }

  warn(text: string): void {
    console.log(`WARN  ${text}`);
  }

  fail(text: string): void {
    console.log(`FAIL  ${text}`);
    this.failed = true;
  }
}
