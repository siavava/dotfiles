# The brief

A brief holds, in this order:

1. The task in the user's words, with screenshot paths.
2. The files or area (`grep` for them if the user named none).
3. What done looks like, as checks to run: lint, typecheck, the specs that
   touch the area, a look in the browser in both schemes and at phone
   width.
4. Whether it may push. For anything visual the default is "do not push or
   open a PR" until the user has seen it.
5. Local-only spec failures of the repo, if it has any.
6. This line, verbatim:

   > Before anything else, invoke the `work:subsession` skill and follow it. If
   > you cannot, read `~/.claude/skills/work/skills/subsession/SKILL.md`.

Paste nothing from that skill into the brief. Its "Rules" section also applies
to your own commits.
