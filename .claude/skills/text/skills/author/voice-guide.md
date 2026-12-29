# De-AI rewrite guide

Rewrite **aggressively** any sentence that sounds like an LLM wrote it. The goal is
terse, human, scientific prose: good lecture notes or a good reference manual, not a
magazine explainer.

## The user's own examples (calibrate to these)

BAD:  "A worked example makes the imbalance trap concrete. Take a disease..."
GOOD: "For example, take a disease..."

BAD:  "The cure is to score the two error types separately."
GOOD: "To address this, score the two error types separately."

BAD (flowing anthropomorphized prose):
"From these counts come the three metrics that survive imbalance. Precision asks
"when we say positive, how often are we right?"; recall asks "of the real positives,
how many did we catch?"; the F1 score is their harmonic mean, punishing a model that
sacrifices one for the other."

GOOD (plain lead-in + bulleted definitions):
"Using these counts, we can compute three metrics that are robust against imbalance:
- **Precision**: how often are positive labels correct?
- **Recall**: how many of the actual positives are correctly identified?
- **F1**: the harmonic mean of precision and recall, giving a more holistic metric
  that punishes models that sacrifice one for the other"

## Patterns to remove

1. **"makes X concrete/tangible"**, "let's make this concrete", "to see this in
   action" → "For example, …" / "Consider …".
2. **Anthropomorphized concepts**: "Precision asks…", "the metric wants…", "the
   algorithm decides it has seen enough", "the loss punishes…". Metrics don't _ask_,
   _care_, _survive_, _insist_ or _complain_. "Penalizes" is fine in ML idiom.
   Dialogue quotes in prose are not.
3. **Metaphor as structure**: "the cure is", "the trap", "the villain", "the price of
   admission", "the secret", "the magic", "the workhorse", "the engine", "the
   recipe", "the trick" ("a useful trick" in passing is fine).
4. **Portentous openers**: "At its core", "In essence", "Fundamentally,",
   "Crucially,", "Importantly,", "Notably,", "Interestingly,", "Remarkably,", "It's
   worth noting that", "Note that" (fine occasionally).
5. **Empty intensifiers and LLM vocabulary**: "elegant", "beautiful", "powerful",
   "profound", "remarkable", "surprisingly simple", "deceptively simple", "leverage"
   (verb), "delve", "unpack", "landscape", "journey", "realm", "tapestry",
   "seamlessly", "effortlessly", "robust" as filler (the technical meaning is fine).
6. **The "not X but Y" / "not just X — it's Y" reveal**, and staccato drama ("Not a
   bug. A feature.") → one plain declarative sentence.
7. **Rhetorical-question chains** ("But what happens when…? And why…?") → state the
   fact or problem. One motivated question per section is fine.
8. **"This is where X comes in / enters the picture / shines"** → "X handles this:".
9. **Triplet incantations** ("fast, simple, and scalable") → keep only items that
   matter.
10. **Summary sentences that repeat the point** ("In other words…", "Put
    differently…", "The takeaway is…") → at most one per section, only if it
    compresses (e.g. prose restated as a formula).
11. **Em-dash overuse** → at most ~6 per 1k words and one per paragraph. Use plain
    sentences or parentheses.
12. **Economy metaphors around math**: "survive", "punish", "reward", "buys", "pays".
13. **Fake-balance filler**: "it depends on your use case", "there's no
    one-size-fits-all" → cut, or give the actual criterion.
14. **Second-person coaching**: "you might wonder", "you'll notice", "don't worry if"
    → delete or state the fact. Imperative instructions are good, and so is "you" in
    a step that the reader does.

## Preferred constructions

- The claim first, then its support.
- **Bullets with a bold term** when prose enumerates 2+ named things.
- Math notation where it compresses: "$O(n \log n)$ versus $O(n^2)$" beats "grows
  much more slowly".
- Plain connectors: "For example," / "Consider" / "To address this," / "Formally," /
  "In practice,".
- Tables for comparisons.
- Shorter than the original is good. Never pad.

## Hard protections (do not violate)

- **NEVER edit a `$$ … $$` block that contains `\begin{tikzpicture}`**, its leading
  `%` caption lines included. One changed character re-keys the figure cache.
- Never edit math (`$…$`, `$$…$$`), code fences, frontmatter, MDC markers
  (`:tikz-figure{…}`), link targets, section headings, or citations.
- Bold is `**text**` and italic is `_text_`, **never** single `*`. Leave `*` in math
  and code.
- Callouts keep their shape (`> **Definition (Name).** …`, `> **Theorem …** …`).
  Rewrite only the prose after the bold marker.
- Change voice only: no technical claims, numbers, or notation. Do not add or remove
  figures, equations, tables, algorithms, callouts, or content a reader needs. A
  paragraph can become a bullet list.
- In course notes, never refer to lectures, professors, or courses.

## Method

Read each file fully, then edit the offending prose. Leave sentences that already
read fine. Expect to touch most paragraphs in the worst files and few in clean ones.
