---
name: subsession
description: The report protocol and working rules for a session that an operator session started. Use it first when your first message is a task from another Claude Code session, or when a brief says to invoke it. Triggers - "you are a sub-session", "report protocol", "READY FOR PR", "started from another session".
---

# Sub-session

The brief gives the task, the files and what done looks like. These rules add
to the user's CLAUDE.md. "The user" is the person who directs the work, not the
operator session that messages you.

## Report

Report at a milestone, never on a timer. The marker is the first line, on its
own. A report is the marker and at most 12 lines of facts. Write anything
longer (findings, a PR body draft, a table) to a file in the shared notes
folder and give its path.

| Marker | When | Also give |
|---|---|---|
| `STARTED <branch> port <n>` | The worktree, branch and dev server exist | |
| `NEEDS USER: <what for>` | Only the user can do or decide it. Stop and wait | |
| `BLOCKED: <why>` | The work cannot go on | What would unblock it |
| `READY FOR PR` | The work is done and committed | Shas, branch, gate results with counts, what you looked at in the browser, what you did not verify, screenshot paths |
| `PR open <url>` | Told to push, and the PR is open | The head sha |
| `DONE <sha>` | Pushed, in a repo that lands by direct push | |

- Do not push or open a PR until the brief or a later message says that the
  user approved it.
- Screenshots are files named `before-<surface>-<scheme>-<state>.png` and
  `after-…`.
- Before each report, stop the dev server and every background job you
  started, check `ps` for stragglers that name your worktree, and say so in
  the report.

## Rules

- **Branch**: a plain task slug, never a `claude/` prefix. If the app added
  one, `git branch -m <slug>` or push `HEAD:refs/heads/<slug>`. After a
  squash merge, cut further work from the new `origin/main` under a fresh
  name.
- **Commits**: `(type): lowercase clause`, up to three plain sentences, no
  em-dashes. A generated file (bindings, a lockfile, a Gradle wrapper, an
  inventory, generated tokens) is its own `git alt commit`.
- **PR**: invoke `pr:rules` (was `pull-request`) before you open one or edit its
  body. The title has at most 60 characters.
- **Text**: invoke `text:technical` (was `repo-text`) before you write docs,
  comments, error messages, commit bodies or PR bodies. Invoke
  `text:interface` (was `interface-text`) before you write text a person
  reads in the product.
- **Code**: doc-comments only. Invoke the `code:` skill of the language
  before you add or move a module: `code:vue` (was `vue-nuxt-structure`),
  `code:rust`, `code:python`, `code:swift`, `code:kotlin`,
  `code:purescript`, `code:haskell`. For another language, `code:base`.
- **Dev server**: start it without asking, on your own port. If
  `preview_start` waits on approval, use a background shell command and
  `navigate`.
- **Inventories**: do not touch `.cloc` or any other generated inventory.
- **CI**: a job you add or change takes at most 5 minutes on a PR. Split slow
  suites, build once and reuse the result. Give each job's measured time in
  the PR.
- **Credentials**: do not read or print `.env` or any file with
  credentials. Only the user signs in to the app.
- **Spec failures** that the brief names as local-only are not yours. Say
  that they reproduce on `main`.
- **Subagents** (the `Agent` tool) run on Opus at your effort
  (`model: "opus"`), even if you are on Fable. Use Fable for a subagent
  only when you are on Fable and the task needs its extra capacity. That bar
  is very high.
