# Figures

## 5. Illustration pass

Add a figure wherever a picture carries the idea better than a paragraph:
data-structure states, algorithm traces, architecture diagrams, trade-off plots,
geometric arguments. Refined scale, not cartoonish. Every caption adds information
(not "diagram of X").

## 6. Visual figure audit

Overlap checkers miss most real defects, so look at every figure.

1. Calibrate on a known-good figure: some render paths add phantom letter gaps that
   do not ship.
2. Render every figure to PNG. Vision agents report text on arrows, curves or other
   text, arrows that overlap nodes or are hidden behind arrowheads, and crossed
   labels.
3. Fix by repositioning (xshift/yshift, anchors), not by shrinking text.
4. Re-render and re-inspect.

Tools in `~/workspace/web/study/transformers/tikz/`:

- `figrender.ts`: PNG render, with the phantom letter gaps.
- `figcheck.ts`: text-vs-text overlaps only, not labels on arrows, boxes or curves.
- `figlabels.ts`: labels on curves.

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

**Layout**: arrows never overlap nodes or disappear behind arrowheads. Labels never
sit on curves or cross. In a crowded region, move the label out, with a leader line
only if needed.
