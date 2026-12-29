#!/usr/bin/env python3
"""Keep the operator's ledger, one row at a time.

usage:
  ledger.py <file> init [label]
  ledger.py <file> set <handle> [key=value ...]
  ledger.py <file> log <text>
  ledger.py <file> show
  ledger.py <file> stalls

set adds the row if the handle is new, and prints only that row. Keys: id
(the local_... session id), task, repo, branch, state, pr, at, next, wt (the
session's worktree path, kept beside the ledger for stalls), log (one log
line to add). A new state sets at to now (UTC) unless at is given.
stalls runs stall.sh on each starting or working session that has a wt, and
prints only the sessions to look at.
"""

import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

HEAD = "| Session | Task | Repo | Branch | State | PR | Last report (UTC) | Next |"
RULE = "|---|---|---|---|---|---|---|---|"
KEYS = ["session", "task", "repo", "branch", "state", "pr", "at", "next"]
STATES = [
    "starting", "working", "NEEDS USER", "BLOCKED", "READY FOR PR",
    "PR open", "merged", "pushed", "DONE", "stalled",
]
STALL_SECONDS = 600


def now():
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M")


def clean(value):
    return " ".join(value.replace("|", "/").split()) or "—"


def handle_of(cell):
    return cell.split(" (")[0].strip()


class Ledger:
    def __init__(self, path):
        self.path = Path(path)
        self.title = "# Operator ledger"
        self.rows = []
        self.log = []

    def read(self):
        if not self.path.exists():
            sys.exit(f"no ledger at {self.path}: run init first")

        for line in self.path.read_text().splitlines():
            if line.startswith("# "):
                self.title = line
            elif line.startswith("|") and line not in (HEAD, RULE):
                cells = [cell.strip() for cell in line.strip("|").split("|")]
                cells += ["—"] * (len(KEYS) - len(cells))
                self.rows.append(dict(zip(KEYS, cells)))
            elif line.startswith("- "):
                self.log.append(line)

        return self

    def row_text(self, row):
        return "| " + " | ".join(row[key] for key in KEYS) + " |"

    def table(self):
        return "\n".join([HEAD, RULE] + [self.row_text(row) for row in self.rows])

    def write(self):
        text = "\n".join([self.title, "", self.table(), "", "## Log", ""] + self.log)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text(text + "\n")

    def find(self, handle):
        for row in self.rows:
            if handle_of(row["session"]) == handle:
                return row

        return None

    def add_log(self, text):
        self.log.append(f"- {now()} {' '.join(text.split())}")


def sidecar(ledger):
    return ledger.path.with_name("worktrees.tsv")


def worktrees(ledger):
    path = sidecar(ledger)
    if not path.exists():
        return {}

    pairs = (line.split("\t", 1) for line in path.read_text().splitlines())
    return {pair[0]: pair[1] for pair in pairs if len(pair) == 2}


def set_row(ledger, handle, pairs):
    given = {}
    for pair in pairs:
        key, sep, value = pair.partition("=")
        if not sep or key not in KEYS[1:] + ["id", "wt", "log"]:
            sys.exit(f"unknown key in '{pair}'")

        given[key] = value

    state = given.get("state")
    if state is not None and state not in STATES:
        sys.exit(f"unknown state '{state}'. Use one of: {', '.join(STATES)}")

    row = ledger.find(handle)
    if row is None:
        row = dict.fromkeys(KEYS, "—")
        row["session"] = handle
        row["state"] = "starting"
        row["at"] = now()
        ledger.rows.append(row)

    if "id" in given:
        row["session"] = f"{handle} ({given['id']})"

    if state is not None and state != row["state"] and "at" not in given:
        row["at"] = now()

    for key in KEYS[1:]:
        if key in given:
            row[key] = clean(given[key])

    if "wt" in given:
        paths = worktrees(ledger)
        paths[handle] = given["wt"]
        lines = [f"{name}\t{path}" for name, path in paths.items()]
        sidecar(ledger).write_text("\n".join(lines) + "\n")

    if "log" in given:
        ledger.add_log(f"{handle}: {given['log']}")

    ledger.write()
    print(ledger.row_text(row))


def stalls(ledger):
    script = Path(__file__).with_name("stall.sh")
    paths = worktrees(ledger)
    found = False

    for row in ledger.rows:
        handle = handle_of(row["session"])
        if row["state"] not in ("starting", "working") or handle not in paths:
            continue

        out = subprocess.run(
            [str(script), paths[handle]],
            capture_output=True,
            text=True,
            timeout=60,
        ).stdout.strip()
        words = out.split()
        age = int(words[-1].rstrip("s")) if words and words[-1][:-1].isdigit() else 0

        if out == "no transcript" or age > STALL_SECONDS:
            found = True
            kind = "idle" if out.startswith("ok") else out
            print(f"{handle}: {kind if kind != 'idle' else f'idle {age}s'}")

    if not found:
        print("no stall")


def main(argv):
    if len(argv) < 3:
        sys.exit(__doc__)

    ledger = Ledger(argv[1])
    command, rest = argv[2], argv[3:]

    if command == "init":
        if ledger.path.exists():
            sys.exit(f"{ledger.path} exists")

        ledger.title = "# Operator ledger" + (f" {rest[0]}" if rest else "")
        ledger.write()
        print(ledger.path)
        return

    ledger.read()

    if command == "set" and rest:
        set_row(ledger, rest[0], rest[1:])
    elif command == "log" and rest:
        ledger.add_log(" ".join(rest))
        ledger.write()
        print(ledger.log[-1])
    elif command == "show":
        print(ledger.table())
    elif command == "stalls":
        stalls(ledger)
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv)
