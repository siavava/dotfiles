---
name: interface
description: Rules for product interface text. Use BEFORE you write, change, or review a label, button, menu, heading, placeholder, tooltip, aria-label, hint, setting description, empty state, toast, confirmation, error message, notification, email, onboarding, or shown server message, or add a component, page, form, or error path. Triggers - "copy", "wording", "microcopy", "this reads awkwardly", "AI slop text". Not for code comments, docs, commit messages, PR bodies (use text:technical), or model prompts.
---

# Interface text

Write what the person sees or can do, in everyday words, usually in one short
sentence. For interface text, this skill overrides `text:simple` (was `asd-ste100`).

In the `detail` product, also read [references/detail.md](references/detail.md)
for the fixed names and the places where texts live.

## Procedure

1. Find each code path that shows the text. The text must be true on all of
   them.
2. Reuse the words of an existing text for the same situation.
3. Remove each word that a person who knows nothing of the code does not use.
4. Update the twins of a changed text: aria-labels, tooltips, tests, snapshots,
   server copies, and code that compares the text.
5. If the correct meaning or name is unclear, ask, with two or three options
   and the recommended one first.
6. Before you report, check each text against the rules.

## Rules

1. **State what the person sees, not what happened behind it.** "No answer.
   Try again.", not "The model returned an empty response."
2. **Be direct.** Name the actor or the fact, with no passive that makes the
   reader ask "by whom?". "Get three perspectives", not "Read it three ways".
3. **Do not point back** at a noun with a clause ("it", "they", "you").
   "Analysis appears next to relevant passages.", not "Analysis appears beside
   the passages it is about."
4. **Omit context that the person cannot use:** comfort, the design's reason,
   what happens after a button is pressed. "Your sign-in expired. Sign in
   again.", not "You were signed out. Sign in to go back to the page you were
   on."
5. **Show the short message first.** Put the reason, numbers, and dates behind
   an info button or a "more" control, without repeating the message.
6. **Name a button by its action, not its mechanism.** "Send later", not "Send
   later with Send all".
7. **Remove a description that repeats its label.** A setting's description
   says what the choice changes for the person.
8. **Use literal words.** "Deleted notes can be restored within 30 days.", not
   "Deleted notes wait here, restorable with all they carried, until they go
   for good." "Getting started", not "Your first hour".
9. **Do not show internal names, codes, or jargon,** or a state word as a
   prefix ("Orphaned: ...").
10. **Use one name for one thing** in the whole product. If two names compete,
    ask which one to keep.
11. **Keep warnings about deletion, lost access, cost, and anything that cannot
    be undone.** Before a deletion that cannot be undone, ask, and name the
    thing: "Delete this passage?"
12. **Do not make a text vague to make it short,** and do not change a text
    that is already plain.

## Form

- Full negative forms: cannot, could not, do not, is not. "You've", "you'll",
  and "it's" are correct.
- American spelling, unless the product has a language setting. Serial comma.
- No em dashes, semicolons, or asides in parentheses.
- Sentence case. Capitalize the names of features and places: "Applies to Chat,
  Ask, and Comment boxes."
- A sentence ends with a period. A label, button, or heading does not.
- Write the plural correctly for 0, 1, and more.
- Keep each placeholder and tag exactly.

## Patterns

| Situation | Text |
| --- | --- |
| Action failed | Could not save that font. Try again. |
| Retry cannot help | Say what can help, or stop: No matches. Try fewer filters. |
| No AI result | No edit suggested. Try rephrasing your request. |
| Paused or limited | Chat is paused. (i) You've reached your monthly AI limit. |
| Setup missing | No AI provider is set up. Add one in Settings › AI. |
| Not supported | This browser does not support dictation. |
| Session ended | Your sign-in expired. Sign in again. |
| Nothing there yet | No annotations yet |
| In progress | Searching your library… |
| Deletion | (Verb) this (thing)? + what is lost: The public link stops working immediately and cannot be restored. |

(i) is the info button. Write "Try again." only where a second try can help.
Offer a tip where a different input can give a better result.
