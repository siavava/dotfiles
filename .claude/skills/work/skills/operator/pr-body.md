# PR body

Invoke `pr:rules` (`~/.claude/skills/pr/skills/rules/SKILL.md`) for the shape
and wording. In addition:

- **Title**: the clause of the branch's one commit, or the batch's theme.
- **Body**: never hard-wrapped.
- **Verification**: give spec counts ("212 passed; whole suite 1,302 files pass,
  2 fail (<names>, the known local-only failures)"). End with a `Not verified:`
  line.
- **Before and after**: if the repo cannot show hosted screenshots, write "No
  hosted screenshots; the values below are as measured." over a table:

  | Place | Before | After |
  |---|---|---|
  | Find row, desktop | 56px rounded field at 16px | 24px square field at 12px |

- **Files**: the output of this command, run in the branch's worktree:
  `git -c core.quotePath=false diff --name-status origin/main...HEAD |
  ~/.claude/skills/work/skills/operator/scripts/files-block.ts`.

An inventory-only PR has the same shape in six lines. Its Verification section
says that CI should find the code unchanged and skip the code legs.
