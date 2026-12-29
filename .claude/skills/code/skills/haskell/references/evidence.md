# Evidence for code:haskell

The evidence is weak. Read on 2026-12-28:

- `~/workspace/play/functors` (`MathFunctors.cabal`, 63e1b41): 24 files,
  1,428 lines, most of them written on 2026-10-15. This is the model.
- `~/workspace/statics/functional-scraper/haskell`: code from 2022-2023
  that its README calls legacy. Do not copy it.

No session transcript and no memory file has a rule of the owner's that is
specific to Haskell.

| Rule | Source |
|---|---|
| `X.hs` is the entry of `X/` | `src/MyLib/Algorithms/Recurrences.hs` and its folder |
| Two kinds of entry module | `Recurrences.hs` re-exports modules; `Annihilators.hs` lists names in sections |
| Explicit exports and imports | All library modules of 2026. `SetTheory.hs` is older and has none |
| Narrow surface | `exposed-modules`: `MyLib`, `MyLib.Algorithms.Recurrences`; the rest in `other-modules` |
| No `Types` module | `Theta` is in `Asymptotic`, `Operator` in `Operator` |
| Haddock | Each module has a header; `Recurrences.hs` lists its parts |
| Cabal | `common warnings` with `-Wall`, `GHC2021`, three stanzas |
| Tests import the entry | `test/Main.hs` with a local `check` function |

## Proposal, not practice

- The repository has no formatter, linter, CI, Makefile or test framework.
- It has one test file for all topics. "One test module for each library
  module" comes from `code:base`.
- No folder has a README. The entry module's Haddock header names each
  part, which does the same work. Whether a folder README is also
  necessary is the owner's decision.
- 18 lines are past 100 columns, most of them in the test.
