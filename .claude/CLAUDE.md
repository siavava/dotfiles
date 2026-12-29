These rules apply in every repository, to every session and subagent.

# Git identity

- `siavava` <amittaijoel@outlook.com> is the default identity. All ordinary
  work goes out under it, GPG-signed.
- `evilalt` <amittaijoel@gmail.com> is for automated changes: dependency
  bumps, fixes on Dependabot branches, lockfile or generated-file refreshes,
  and the work of a bot or a scheduled job.

Commit automated changes with `git alt commit …`. The alias sets the evilalt
name and email for that command only. Those commits are unsigned by design:
do not sign them or add a key. Never change `user.name` or `user.email`. A
squash merge of a bot's pull request takes
`--body "Co-authored-by: evilalt <amittaijoel@gmail.com>"`.

No Claude attribution anywhere: no `Co-Authored-By` trailer on a commit, no
"Generated with Claude Code" line in a PR body.

# Code layout

- Width: 80 columns preferred, 100 when a line cannot break well, 130 only
  when there is no other way. Templates, sass and markdown included.
- A long definition or call has one argument per line. Long strings
  concatenate across lines. Long object literals have one field per line.
- Every `if`, `else` and `for` has braces, with the body on the next line.
- Blank lines separate the steps of a function.

# Background work

Nothing an agent starts may outlive its report.

- Before you report a task done, list what you started in the background
  (commands, scripts, dev servers, subagents). Wait for the ones the result
  depends on. Kill the others, and any that is stuck at a prompt, by process
  group.
- Bound every wait: a timeout on a foreground command, a deadline on a poll
  loop. When it passes, kill the process and report that it was killed and
  what it had done.
- Never run a command that can prompt: a prompt in a non-interactive shell
  hangs. `rm`, `cp` and `mv` are aliased to `-i`: call `command rm`,
  `command cp`, `command mv`. No `read`, no editors, no interactive git
  flags. Give each answer on the command line (`yes |`, `--yes`, `-y`).
- An orchestrator checks for its subagents' stragglers before its own
  report: `ps` for processes whose arguments name the session's scratchpad,
  its worktree or the project. Kill them, then report.

# Skills to invoke first

- Before you open, edit or merge a pull request: `pr:rules`
  (was `pull-request`).
- Before you write text into a repository (docs, comments, messages,
  labels, commit bodies, PR bodies): `text:technical` (was `repo-text`).
- Before you work in a Vue or Nuxt repository: `vue-nuxt-structure`.

Never auto-merge a pull request or arm merge-when-ready. Merge only when the
user asks.
