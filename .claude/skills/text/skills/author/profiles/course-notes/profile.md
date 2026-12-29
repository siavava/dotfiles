# Profile: course notes

A subject's notes in a course-notes site: lessons with TikZ figures and worked
math, written from reference books.

- A unit is a lesson. A section is a module. The corpus is one subject.
- Target: 30–70 lessons, 80k–300k words and 100+ figures per subject, at the
  quality of a well-edited textbook.

## Sources

The reference books are the only citable sources. Never cite or hint at
lectures, professors, or courses ("in lecture", "the professor").

## Files to read

| File | Phases |
| :--- | :--- |
| [content-standards.md](content-standards.md) | 2, 3, 4, 7 |
| [tikz.md](tikz.md) | 2, 3, 4, 5, 6 |

## Density

Density is that of a technical paper, not a blog. A 3–5k word lesson has 5–10
display-math blocks, 2–5 figures, 1–3 tables, and an algorithm block where a
procedure is central.

Phase 4 is "math over prose": rewrite a part that has dense prose, little math
and few figures. The first choices are terse scientific language and math
notation.

The upper limit of a lesson is ~6–8k words. Split a lesson that exceeds the
limit or covers two ideas into a NN-part-2 lesson.

## Voice pass

The frontmatter fields with prose:

- Lesson files: the prose inside the `summary:` block scalar.
- Subject `index.md` files: the prose inside `blurb:`, `description:`, and the
  `brief:` list's `p:` and `caption:` values.

## Verification gate

- The render-error marker: `grep -rl "katex-error" <output-dir>` returns
  nothing.
- All figures render (see the build's rendered/live counts).
- The diff has no changed tikz internals (`tikzpicture|\\draw|\\node|% *caption`),
  code-fence lines or headings, and no added single-`*` emphasis:
  `grep -E '(^|[ (])\*[A-Za-z][^*]{0,60}\*([ .,;:)]|$)'` on added lines without
  `$` or backticks.

## Hard protections

- Outside figure passes, never edit `$$…tikzpicture…$$` blocks, including
  `% caption` lines.
- The component markers are MDC markers (`:tikz-figure{…}`).

## `~/workspace/web/study`

For another repo, first map its content dir, build command, output dir and
figure pipeline.

- Lessons: `content/<group>/NN.subject/NN.module/NN.lesson.md`. A subject's
  `index.md` has only frontmatter: `blurb`, `description`, `brief`.
- Build: `bun run generate`, never while a dev server runs. Output:
  `.output/public`.
- Generate also runs `scripts/sweep-tikz.ts` on the figure cache (`.cache/tikz`)
  and `scripts/cache-blobs.ts save` to Netlify Blobs. Confirm `+0/0 uploaded`, or
  that new figures uploaded.
