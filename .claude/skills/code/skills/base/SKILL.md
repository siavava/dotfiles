---
name: base
description: The code rules that hold in every language - atomic modules that compose, file and function size, tests in their own files, a README per folder, comments, width, generated code and the gate. The language skills (code:rust, code:python, code:swift, code:kotlin, code:haskell, code:purescript, code:vue) compose it. Use it BEFORE you add, move, split or review a module in a language that has no skill of its own. Triggers - "module", "refactor", "split this file", "file is too long", "folder structure", "where do the tests go".
---

# Code: base rules

Read the repo's rules first: its `CLAUDE.md`, `CONTRIBUTING`, `STATUS.md`,
the layout section of its README, and its lint config. A repo's rule wins
over this skill. "Code layout" in `~/.claude/CLAUDE.md` also holds.

- **Atomic modules.** A module has one job, and its name states the job.
  Build a feature from small modules. A folder of long files that together
  hold a feature is not a module.
- **Shared logic lives once.** If two modules use the same logic, move it to
  a module that both depend on.
- **Sub-folders by concern.** Do not add to a large flat folder. Group
  related files in a sub-folder that has one entry file.
- **Narrow visibility.** Expose only what another module uses. The entry
  file is the module's surface.
- **File size.** A source file has about 700 lines, 1000 at worst. Split by
  concern, not by line count. Do not make a file longer when it has more than 700
  lines.
- **Functions** are short and read as named steps.
- **Tests** go in their own files, never in a file that holds logic.
- **README per folder.** One line for each file or sub-folder. Change it in
  the same commit as the files.
- **Comments.** Write doc-comments on what a module exposes. Do not narrate
  the code. A one-line caveat is only for a real trap, and is rare.
- **Width.** 80 columns, 100 when a line cannot break well, never past 130.
  The repo's own formatter or linter holds the width. Do not add a script
  or a CI job for it.
- **Generated code** has its own file, a header that names its generator,
  and its own commit (`git alt commit`). Do not edit it by hand.
- **Gate.** Before you report a change done, run the format, lint and test
  commands that the repo's CI runs, with CI's toolchain. If the repo has
  no CI, run the commands that its README or `Makefile` gives.

Change only what the task needs. Old code that breaks a rule stays unless
the task is to fix it. New code obeys the rules.

`references/evidence.md` gives the source of each rule.
