---
name: handoff
description: Write a session-handoff document so any fresh session can resume this work. Use it when the user wants to continue the work in a new session. Triggers - "/work:handoff", "/handoff", "write a handoff", "hand this off to a new session".
---

# Session handoff

Write the state of the current session into a document that a new session, with
none of this context, can read and resume from. To capture the session's method
as a reusable skill instead, see `work:distill`.

## Scope and location

- If the user passes arguments (`/work:handoff <scope>`), restrict the handoff
  to that scope.
- If the session covered several unrelated streams of work, write one handoff
  for each stream, each with its own slug.
- Write to `.claude/handoffs/<YYYY-MM-DD>-<short-slug>.md` in the current
  project. Create the directory if it does not exist.
- If a handoff from today for the same stream of work exists there, update that
  file. Do not create a second one.

## Sections

Use these sections, in this order:

1. **Goal**: what the user ultimately wants to achieve, in 2-3 sentences.
2. **State of play**:
   - Done, with evidence: commits pushed, tests passing, builds green.
   - In flight: partially complete work, with exactly what remains.
   - Not started, but already agreed on.
3. **Key decisions**: each choice made during the session and the reason for
   it. Include decisions that were reversed, and why.
4. **How to verify**: the exact commands and checks that prove the current state
   works, such as build commands, test suites and error-scan greps. Include
   their last known good output.
5. **Gotchas**: what caused trouble this session. Include flaky tooling, sharp
   edges, things that look wrong but are intentional, and things that look fine
   but are broken.
6. **Next steps**: an ordered, actionable list. Each step is self-contained,
   with file paths, function names and the acceptance criterion.
7. **Pointers**: a short annotated list of the key files touched, relevant
   scratchpad and artifact paths, and related handoffs or skills.

## Rules

- Write for a reader with no context. Do not use session shorthand or "as
  discussed above". Expand every codename on first use.
- State only facts from this session's actual history. Never invent or
  embellish state. If something is uncertain (for example, a background task
  that may not have finished), say so explicitly.
- Keep the document under about 150 lines. Omit process narration ("first I
  tried...") unless the failed attempt is itself a gotcha.

## Report

Print the file path and a 5-line digest to the user.
