---
name: technical
description: House rules for text that an agent writes into a repository - READMEs and docs, docstrings, comments, labels, table headings, CLI help, log lines, error messages, commit bodies and PR bodies. Use it BEFORE you write or change such text. Composes text:simple. Not for interface text a person reads in a product (use text:interface), creative or marketing copy, quoted text, or text the product generates for its users.
---

# Repo text

1. Invoke the `text:simple` skill (was `asd-ste100`) and obey it. Use strict
   mode for procedures, error messages and labels. Use STE-flavored mode
   for READMEs, docstrings, comments and PR bodies.
2. Write the text this way the first time. Decide what the reader must
   learn, then write that. Do not convert a draft sentence by sentence: the
   result can have a different order and a different number of sentences.
3. Apply the house rules below.

## House rules

- **Things do not act.** Options, files, commands and programs do not
  "cap", "need", "want" or "know". Write "Each run costs money, capped by
  `--max-usd`", not "two options cap it". Use the passive or name the fact.
- **No dramatic additions or restatements**: "and nothing else", "at
  once", a closing sentence that repeats the point, a clause that only sets
  up the next one ("A run costs money, so ...").
- **Natural sentences**: possessives ("the author's sentences", not "the
  sentences of the author"), "so" and "see" (not "Thus" and "Refer to"), a
  colon before the parts of a thing. The passive is correct when the actor
  does not matter. Vary the subject of the sentences.

## The text:simple skill

The skill is pinned to commit `c5026c9`. Unless the user asks, do not
update the skill and do not run `npx skills update`. The linter
`~/.claude/skills/text/skills/simple/scripts/ste-lint.py` is an optional
check. A clean result does not replace the rules.
