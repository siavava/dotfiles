# Figures

The profile gives the rules of the figure language (TikZ, Mermaid, SVG) and the
render tools.

## 5. Illustration pass

Add a figure wherever a picture carries the idea better than a paragraph:
data-structure states, algorithm traces, architecture diagrams, trade-off plots,
geometric arguments, the screens of a flow. Refined scale, not cartoonish. Every
caption adds information (not "diagram of X").

## 6. Visual figure audit

Overlap checkers miss most real defects, so look at every figure.

1. Calibrate on a known-good figure: some render paths add defects that do not
   ship.
2. Render every figure to PNG. Vision agents report text on arrows, curves or
   other text, arrows that overlap nodes or are hidden behind arrowheads, and
   crossed labels.
3. Fix by repositioning, not by shrinking text. In a language that places the
   nodes itself (Mermaid), change the structure of the graph or split it.
4. Re-render and re-inspect.

## Layout

Arrows never overlap nodes or disappear behind arrowheads. Labels never sit on
curves or cross. In a crowded region, move the label out, with a leader line
only if needed.
