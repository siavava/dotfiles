---
name: haskell
description: The structure of the user's Haskell code - a module tree where `X.hs` is the entry of the folder `X/`, explicit export lists, a narrow `exposed-modules` list, Haddock headers and a shared warnings stanza in the cabal file. The evidence is one small library, so part of this skill is a proposal. Use it BEFORE you add, move, split or change a module, a cabal stanza or a test in a Haskell repository, and when you review one. Triggers - ".hs", ".cabal", "cabal", "GHC", "Haddock", "Haskell".
---

# Code: Haskell

Invoke `code:base` and obey it. The reference is
`~/workspace/play/functors`, a small library with no CI. The first list
gives what its code does. The second list is a proposal: ask the user
before you add those tools.

The names in this tree are examples from the reference.

```
src/MyLib/Algorithms/Recurrences.hs       entry: re-exports its parts
src/MyLib/Algorithms/Recurrences/
  Trees.hs  AkraBazzi.hs                  one method in each
  Annihilators.hs                         entry with a curated export list
  Annihilators/{Operator,Roots,Solve}.hs
test/Main.hs
```

- **The module name is the path.** A module that has parts is `X.hs`, the
  entry of the folder `X/`. Each part has one job.
- **An entry module** re-exports whole modules, or lists each name in
  sections (`-- * Solving`) so that the helpers of its parts stay hidden.
- **Explicit export list** in each module, and an explicit import list when
  a module imports a sibling. A type is in the module of its operations: no
  `Types` module.
- **Narrow package surface.** `exposed-modules` has the entry modules
  only. All other modules are in `other-modules`.
- **Haddock**: a header on each module. The entry lists each part and its
  job. Functions have `-- |` with a `>>>` example.
- **Cabal**: one `common warnings` stanza with `-Wall` that the library,
  the executable and the test-suite import. `default-language: GHC2021`.
- **Tests** are in `test/` and import only the public entry module.

Proposal (not in any repo yet):

- One test module for each library module, not one `test/Main.hs`.
- A formatter (fourmolu) at 80 columns, hlint, and `cabal build` and
  `cabal test` as the gate.

`references/evidence.md` has the sources.
