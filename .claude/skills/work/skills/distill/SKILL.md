---
name: distill
description: Review the session's work and distill its method into a reusable global skill that can replicate it anywhere. Use it when the user wants to repeat this session's work in other sessions. Triggers - "/work:distill", "/git-good", "turn this session into a skill", "make a skill from this work".
---

# Distill a session into a skill

Review the work of the session, then write a global skill that lets a fresh
session replicate that work in one attempt, at the same quality. To capture the
session's state for a resume instead, see `work:handoff`.

## Phase 1: Review the work

If the user passed arguments, review only that scope. If the session mixed
several unrelated efforts and the user gave no scope, ask which one to distill.

Reconstruct what was done, from start to end, before you write anything:

1. Read the session history: what the user asked for, the approach taken, and
   every significant correction the user made. Corrections are the most
   valuable content: they show the difference between the first attempt and the
   accepted result.
2. Inspect the artifacts: `git log` and `git diff` for the session's commits,
   files created or edited, scratchpad guides written for subagents, and the
   verification commands with their outputs.
3. Identify the repeatable method: phases, ordering constraints, how work was
   split and run in parallel, quality gates, and the failures met with their
   fixes.
4. List the rules that were enforced but never written down: style conventions,
   things deliberately not touched, and protections against breaking adjacent
   systems.

## Phase 2: Write the skill

### Name and location

Create `~/.claude/skills/<name>/SKILL.md`, with one directory for each skill. If
the skill belongs to a group, create
`~/.claude/skills/<group>/skills/<name>/SKILL.md` instead. It is then invoked as
`<group>:<name>`. `~/.claude/skills/README.md` lists the groups.

Pick a name that says what the skill does: verb first, kebab-case, for example
`author-course-notes` or `migrate-api-versions`. Never name it after this
session or the project unless the skill is inherently project-bound.

### Frontmatter

```markdown
---
name: <kebab-case-name>
description: <one paragraph: what it does, what inputs it needs, when to trigger it>
---
```

### Body

Make the body complete. With it, a session that has no memory of this session,
this repo or this user must produce work of the same quality. Test every line
against that bar. Include at least these parts:

1. **Inputs**: what the skill must be given (files, references, scope choices),
   and what to ask the user when something is missing.
2. **The method**: the full procedure, phase by phase, with ordering constraints
   and the reason for each phase. If the session ran work in parallel, include
   how the work was split, what each agent was told and how the results were
   merged.
3. **The standards**: every style and quality rule enforced this session, stated
   as a rule. Add a BAD → GOOD example wherever the session produced one. The
   corrections that the user made must appear here.
4. **Hard protections**: what must never be touched or broken, and the failures
   seen this session with their fixes.
5. **Verification**: the exact gates that prove the work is done: the commands,
   what clean output looks like, and what to do on failure.
6. **Scaling notes**: how the method changes with size (one file or a whole
   corpus), and when to use subagents or work inline.

Name project-specific paths and tools only in a clearly marked "project
integration" section. Describe generic fallbacks there for other contexts.

## Rules

- Write the skill as instructions to a model, not as documentation for people:
  imperative voice, concrete thresholds, no motivational filler.
- Do not copy in whole reference documents that a future session can read
  itself. Point to them, and copy in only the parts the skill depends on.
- A scratchpad guide from this session, such as a style guide given to
  subagents, may already hold part of the method verbatim. If so, copy it into
  the skill directory as a supporting file. Reference it from `SKILL.md`.

## Report

Print the skill path and a one-paragraph summary. Remind the user that any
future session can invoke the skill by name.
