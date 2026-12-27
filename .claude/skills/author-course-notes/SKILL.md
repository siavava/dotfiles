---
name: author-course-notes
description: Write a subject's course notes (lessons, TikZ figures, worked math) from reference books, and run the follow-up passes - coverage audit, gap filling, figure-overlap sweep, lesson splitting, voice cleanup, frontmatter polish, build verification. Use when asked to write, extend, or overhaul a subject's notes in a course-notes site, or to run any of these passes.
---

# Author course notes

Target: 30–70 lessons, 80k–300k words and 100+ figures per subject, at the quality
of a well-edited textbook.

## Inputs

Ask for what is missing:

1. **Reference books**: the only citable sources, recorded per subject. A list from
   the user is a hard whitelist. Never cite or hint at lectures, professors, or
   courses ("in lecture", "the professor").
2. **Scope**: a new subject, an extension, or specific passes.
3. **Repo**: `~/workspace/web/study` is described below. For another, first map its
   content dir, build command, output dir and figure pipeline.

## Phases

Do a full run in order: 1 coverage plan, 2 author lessons, 3 coverage audit and gap
fill, 4 math over prose, 5 illustration pass, 6 visual figure audit, 7 simplify and
split, 8 voice pass, 9 verification gate, 10 commit.

Read before the phase starts:

| File | Phases |
| :--- | :--- |
| [lessons.md](references/lessons.md) | 1, 2, 3, 4, 7 |
| [content-standards.md](references/content-standards.md) | 2, 3, 4, 7 |
| [figures.md](references/figures.md) | 2, 3, 4, 5, 6 |

Prefer agents to scripted edits over many files. Before a scripted one, read
[bulk-edits.md](references/bulk-edits.md).

### 8. Voice pass

Run two fleets in turn. Each agent reads its guide:

1. Body prose, never frontmatter: [voice-guide.md](voice-guide.md).
2. Frontmatter prose: [voice-guide-frontmatter.md](voice-guide-frontmatter.md).

### 9. Verification gate

Run the full static build. Required:

- Exit 0, and the expected route count. Record it: a drop means a truncated lesson
  or a broken link.
- `grep -rl "katex-error" <output-dir>` returns nothing.
- All figures render (see the build's rendered/live counts).
- The diff has no changed tikz internals (`tikzpicture|\\draw|\\node|% *caption`),
  code-fence lines or headings, and no added single-`*` emphasis:
  `grep -E '(^|[ (])\*[A-Za-z][^*]{0,60}\*([ .,;:)]|$)'` on added lines without `$`
  or backticks.

### 10. Commit

- Commit or push only on an explicit ask.
- Signed commits, grouped by subject or module, each under ~1k changed lines.
- `(type): lowercase description`, with type feat, fix, update or cleanup
  ("clarify language in…", "add worked examples to…").
- Never mention the model or automation. No co-author trailer.

## Hard protections

- Outside figure passes, never edit `$$…tikzpicture…$$` blocks, including
  `% caption` lines.
- Never edit math, code fences, MDC markers, link targets, or frontmatter (except
  in the frontmatter pass).
- Prose passes change voice only: no headings, claims, numbers, or notation. A
  paragraph can become a definition list.
- Never delete coverage.
- Flag suspected factual errors for a separate fix.

## Fleets

- Shards: ~50k words or 10–15 files per agent, disjoint, in path order. 20–30
  background agents is normal for a full corpus.
- Give the whole fleet one written guide (style, hard protections, method) in a
  scratchpad file, never per-agent variants.
- Agents report edits per file, and the files already clean.
- If an agent fails, resume the same agent by message, never a fresh one on its
  shard. Trust its transcript over your notes. Tell it to skip finished files and
  to check the in-flight file on disk first.
- Run no dev server during a fleet pass: bulk edits crash it.

## `~/workspace/web/study`

- Lessons: `content/<group>/NN.subject/NN.module/NN.lesson.md`. A subject's
  `index.md` has only frontmatter: `blurb`, `description`, `brief`.
- Build: `bun run generate`, never while a dev server runs. Output:
  `.output/public`.
- Generate also runs `scripts/sweep-tikz.ts` on the figure cache (`.cache/tikz`)
  and `scripts/cache-blobs.ts save` to Netlify Blobs. Confirm `+0/0 uploaded`, or
  that new figures uploaded.
