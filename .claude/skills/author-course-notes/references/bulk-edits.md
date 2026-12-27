# Bulk-edit hazards

- Inline `$…$` can span lines, so naive `$`-pairing desyncs and eats `**bold**`.
- A converted token can merge with the next letter: guard it with `{}`.
- Text-mode contexts (`\textsc{…}`) reject math-mode commands.
- Mask code fences and math with private-use characters (U+E000 range), not ASCII
  sentinels.

Run the verification gate after each sweep.
