import { sortUnique, textLength } from "./locale.ts";
import type { Report } from "./report.ts";
import { gh, trimNewlines } from "./spawn.ts";

const TITLE_MOST = 60;

/** Words that tell how the work went, in place of what the change does. */
const TOLD = new RegExp(
  "the owner asked|the user wanted|a follow-up from|per the brief"
    + "|the brief|approved|turned it down|generated with|co-authored-by",
  "gi",
);

const PARTS = [
  "## Why",
  "## What",
  "## Verification",
  "<summary>Files</summary>",
];

interface PullRequest {
  title: string;
  head: string;
  body: string;
}

export function checkPullRequest(
  report: Report,
  number: string,
  repo: string,
): void {
  const pr = readPullRequest(number, repo);

  if (pr === undefined) {
    report.fail(`cannot read PR ${number}`);

    return;
  }

  checkTitle(report, pr.title);
  checkHead(report, pr.head);
  checkBody(report, pr.body);
}

function readPullRequest(
  number: string,
  repo: string,
): PullRequest | undefined {
  const place = repo === "" ? [] : ["--repo", repo];
  const fields = ["--json", "title,headRefName,body"];
  const answer = gh(
    ["pr", "view", number, ...place, ...fields],
    { stderr: "ignore" },
  );

  if (answer.code !== 0 || answer.text === "") {
    return undefined;
  }

  const values = JSON.parse(answer.text) as Record<string, unknown>;

  return {
    title: trimNewlines(String(values.title ?? null)),
    head: trimNewlines(String(values.headRefName ?? null)),
    body: trimNewlines(String(values.body ?? null)),
  };
}

function checkTitle(report: Report, title: string): void {
  const length = textLength(title);

  if (length > TITLE_MOST) {
    report.fail(`PR title has ${length} characters (${TITLE_MOST} at most)`);
  } else {
    report.ok(`PR title, ${length} characters`);
  }
}

function checkHead(report: Report, head: string): void {
  if (head.startsWith("claude/")) {
    report.fail(`PR head '${head}' has the claude/ prefix`);
  } else {
    report.ok(`PR head ${head}`);
  }
}

function checkBody(report: Report, body: string): void {
  const told = narration(body);

  if (told.length > 0) {
    report.fail(`PR body has: ${told.join(",")}`);
  } else {
    report.ok("PR body wording");
  }

  for (const part of PARTS.filter((text) => !body.includes(text))) {
    report.fail(`PR body lacks ${part}`);
  }
}

/** The phrases of a body that a pull request must not have. */
function narration(body: string): string[] {
  return sortUnique(body.match(TOLD) ?? []);
}
