# Content standards

- **Voice**: `../../voice-guide.md` applies to all prose, callouts and `summary`
  included.
- **Callouts**: definitions, theorems, lemmas and invariants use
  `> **Definition (Name).** …`. A bare `> …` renders as a quotation.
- **Algorithms**: ```` ```algorithm ```` fences with keyword pseudocode
  (`for each … do`, `repeat … until`), not narrated steps ("Loop for each…").
  `\quad` and `\;` render literally outside `$…$`.
- **Emphasis**: `**bold**`, `_italic_`, never single `*`.
- **Internal links**: absolute, without numeric prefixes
  (`/subject/module/lesson`), or the link crawl returns 404.
- **Footnotes** cite the reference with section numbers.

## Math

- Superscript star: `a^\ast`, or `\ast{}b` before a letter. `\textsc{A*}` keeps a
  raw `*`.
- Dollar sign in math: `\text{\textdollar}`. A bare `\textdollar` fails in KaTeX,
  and `\$` inside `$…$` breaks the markdown math splitter.
- Display math in a blockquote: put each `$$` on its own `> ` line.
- Define shared operators once in the site's macro map, not with repeated
  `\operatorname{…}`. In `~/workspace/web/study` that is
  `configs/latex/operators.ts`, shared with TikZ by
  `transformers/tikz/preamble.ts`.

## Lesson frontmatter

- `title`, `module`, `moduleNumber`, `lessonNumber`, `topics`
- `order`: moduleNumber × 100 + lessonNumber
- `summary: >`: plain, factual card text
- `sources`: book and section refs, from the whitelist only
- `draft: true` until released
