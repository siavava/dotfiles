# TikZ figures

## Tools

In `~/workspace/web/study/transformers/tikz/`:

- `figrender.ts`: PNG render. It adds phantom letter gaps that do not ship, so
  calibrate on a known-good figure.
- `figcheck.ts`: text-vs-text overlaps only, not labels on arrows, boxes or
  curves.
- `figlabels.ts`: labels on curves.

Fix an overlap by repositioning (xshift/yshift, anchors), not by shrinking text.

## TikZ standards

Block order: `$$`, `% caption: …` lines, `\begin{tikzpicture}` immediately after,
code, `$$`. Any edit, caption included, re-renders the figure.

**Colors**

- `\definecolor` goes inside the tikzpicture.
- One accent plus neutrals. Muted lines and text use `black!45–55`: a low-N
  `gray!N` becomes invisible when colors map to the theme.
- Fills are a light tint (`acc!8`–`acc!14`) with a solid outline, never solid accent.

**Node text** has a minimal font set:

- No Greek letters or math arrows: they garble. Put Greek in captions or prose. Draw
  arrows, or use `=`, `-`, `:`.
- No bare `|` (use `$|$`), `° µ ± —` or `\text…` companions: they crash the
  renderer.
- Break fi/fl ligatures as `f\/i`.

**3-D**: `\tdplotsetmaincoords{θ}{φ}` goes between the caption and
`\begin{tikzpicture}`. Draw far cells first (anti-diagonal).
