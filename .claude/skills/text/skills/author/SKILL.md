---
name: author
description: Write a large body of text from sources (course notes, a documentation site, a handbook, a reference manual, a book) and run the follow-up passes - coverage plan, coverage audit, gap filling, structure over prose, figures, figure-overlap sweep, splitting, voice cleanup, frontmatter polish, build verification. Use when asked to write, extend, or overhaul a subject's notes in a course-notes site, a set of docs or guide pages, or to run any of these passes over many files.
---

# Author a corpus

Use this skill for text that is too large for one sitting: many files, written
from sources, at the quality of a well-edited book. For one page or one README,
use `text:technical` alone.

## Terms

- **Corpus**: the whole body of text, such as one subject's notes or one docs
  site.
- **Unit**: one file that a reader opens: a lesson, a page, a chapter.
- **Section**: a group of units: a module, a part.
- **Source**: a book, a spec, a codebase or a paper that the text is written
  from.
- **Profile**: the rules of one kind of corpus, in `profiles/`.

## Profiles

A profile gives the size targets, the content standards, the figure rules and
the repo layout of one kind of corpus. Read the profile before phase 1. Its
rules add to this file, and a profile rule wins.

| Corpus | Profile |
| :--- | :--- |
| Course notes | [profiles/course-notes/profile.md](profiles/course-notes/profile.md) |
| Documentation site | [profiles/docs-site/profile.md](profiles/docs-site/profile.md) |

If no profile fits, write these facts down first, in a scratchpad file. The
later phases read them from it:

- The reader, and what the reader knows already.
- The kinds of unit, and the size and the upper limit of each.
- The style guide: the repo's own, or `voice-guide.md`.
- The markup that a prose pass must not change, and a search that finds a
  change to it in a diff.
- The frontmatter fields that hold prose.
- The figure language, and how to render one figure to an image.
- The build command, the output folder, and the text that the build leaves in
  the output when a page fails to render.

If the user will write this kind of corpus again, offer to save that file as a
new profile.

## Inputs

Ask for what is missing:

1. **Sources**: the only material that the text can come from, recorded for
   each corpus. A list from the user is a hard whitelist. If two sources can
   disagree, ask which wins.
2. **Scope**: a new corpus, an extension, or specific passes.
3. **Repo**: the content folder, the build command, the output folder and the
   figure pipeline. A profile can give these. If none does, find them first.
4. **Reader**: who reads the corpus, and what they know already.
5. **Voice**: [voice-guide.md](voice-guide.md) is the default. If the repo has
   its own style guide, the repo's guide wins. Docs for a product or a repo
   also obey `text:technical`, which wins over `voice-guide.md`.

## Phases

Do a full run in order: 1 coverage plan, 2 author units, 3 coverage audit and
gap fill, 4 structure over prose, 5 illustration pass, 6 visual figure audit,
7 simplify and split, 8 voice pass, 9 verification gate, 10 commit.

Skip phases 5 and 6 for a corpus that needs no figures.

Read before the phase starts:

| File | Phases |
| :--- | :--- |
| [phases.md](references/phases.md) | 1, 2, 3, 4, 7 |
| [figures.md](references/figures.md) | 2, 3, 4, 5, 6 |
| The profile's files | As the profile says |

Prefer agents to scripted edits over many files. Before a scripted edit, read
[bulk-edits.md](references/bulk-edits.md).

### 8. Voice pass

Run two fleets in turn. Each agent reads its guide:

1. Body prose, never frontmatter: [voice-guide.md](voice-guide.md).
2. Frontmatter prose, if units have prose in frontmatter:
   [voice-guide-frontmatter.md](voice-guide-frontmatter.md).

### 9. Verification gate

Run the full build. Required:

- Exit 0, and the expected count of pages. Record the count: a drop means a
  truncated unit or a broken link.
- No render-error marker in the output. The profile names the marker.
- All figures render.
- The diff of a prose pass has no changed figure source, code-fence line or
  heading, and no markup that the house style forbids. The profile gives the
  searches.

### 10. Commit

- Commit or push only on an explicit ask.
- Signed commits, grouped by corpus or section, each under ~1k changed lines.
- `(type): lowercase description`, with type feat, fix, update or cleanup
  ("clarify language in…", "add worked examples to…").
- Never mention the model or automation. No co-author trailer.

## Hard protections

- Outside figure passes, never edit figure source, captions included. A
  diagram in a code fence (Mermaid) is figure source.
- Never edit math, code fences, component markers, link targets, or
  frontmatter (except in the frontmatter pass).
- Prose passes change voice only: no headings, claims, numbers, or notation. A
  paragraph can become a definition list.
- Never delete coverage.
- Flag suspected factual errors for a separate fix.

## Fleets

- Shards: ~50k words or 10–15 files per agent, disjoint, in path order. 20–30
  background agents is normal for a corpus of 200k words. A corpus of 40 short
  pages needs 3 or 4.
- Give the whole fleet one written guide (style, hard protections, method) in a
  scratchpad file, never per-agent variants.
- Agents report edits per file, and the files already clean.
- If an agent fails, resume the same agent by message, never a fresh one on its
  shard. Trust its transcript over your notes. Tell it to skip finished files and
  to check the in-flight file on disk first.
- Run no dev server during a fleet pass: bulk edits crash it.
