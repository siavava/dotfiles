# De-AI frontmatter pass

Rewrite AI-sounding prose in the frontmatter: readers see it on cards, hovers and
index pages.

First read `~/.claude/skills/text/skills/author/voice-guide.md`. All of it applies,
except its ban on frontmatter edits for these fields.

## Edit ONLY

The profile names the frontmatter fields that hold prose. For course notes:

- Lesson files: the prose inside the `summary:` block scalar.
- Subject `index.md` files: the prose inside `blurb:`, `description:`, and the
  `brief:` list's `p:` and `caption:` values.

Everything else stays byte-identical: the body, keys, key order, list structure, the
scalar indicator (`>` / `|`), `title`, `module`, `order`, `topics`, `sources`,
`status`, `draft`, `fig`/`n`/`large`, and math `$…$`. You may drop an inline HTML tag
(`<strong>`, `<em>`), but add no markup.

## YAML safety

- Keep the block scalar's exact indentation (usually 2 spaces deeper than the key).
- In a block scalar, colons, quotes and dashes are safe, but do NOT start a line with
  `- `, add blank lines, or change the trailing newlines.
- Keep the quoting style of single-line values (`caption: "…"`).
- Keep summaries the same length or shorter.

## Voice targets seen in course-notes summaries

"X is a trap", "honest reporting", "real or luck", "the cure is structure",
"the trick", "in disguise", "cashes that in", "changed everything", "the through-line",
"embarrassingly simple", "Depth is the trick", "Learning is just calculus run backwards",
"Scale turned the recipe into a revolution", anthropomorphized models/metrics,
"not X but Y" reveals, teaser/cliffhanger sentences. State plainly what the lesson
covers.

## Method

Read only the frontmatter (the first ~45 lines, more if the summary runs longer).
Leave prose that is already plain. Report the files touched and the files already
clean.
