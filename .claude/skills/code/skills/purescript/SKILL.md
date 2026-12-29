---
name: purescript
description: The structure of the user's PureScript code inside a Nuxt app - a module beside the code it powers, explicit export lists, a thin `setup` over pure functions, typed TypeScript FFI, generated shims, and tests under test/Test. Use it BEFORE you add, move, split or change a PureScript module, its FFI or its test (mainly the portfolio site), and when you review one. Triggers - ".purs", "spago", "purs-tidy", "PureScript", "FFI", "vue-bridge", "#purs".
---

# Code: PureScript

Invoke `code:base` and obey it. For the Vue side, invoke `code:vue`.
`~/workspace/web/portfolio` is the reference. The names in this tree and in
the rules are examples from it.

```
app/utils/coder/Coder.purs            App.Utils.Coder
app/components/map/InterestMap.purs   the feature: a thin `setup`
app/components/map/interest-map/      its pure parts: Graph, Geometry
app/ffi/utils/coder.ts                typed FFI, same path in kebab-case
packages/vue-bridge/                  module Vue: Ref, computed, onMounted
test/Test/Utils/Coder.purs            exports `suite`
```

- **A module is beside the code that it powers**, in the Nuxt tree. There
  is no separate PureScript source tree. Utils, stores and composables
  have one kebab-case folder for each module. Do not put PureScript in
  `app/pages/` or `app/plugins/`.
- **Module name of a component**: omit the area folder.
  `app/components/bio/IndexPage.purs` is `App.Components.IndexPage`.
- **Explicit export list** in each file, one name on each line. No module
  re-exports another, and there is no `Types` module. Import directly.
- **Pure parts first.** Logic goes in exported pure functions or in a
  sub-module (`InterestMap.Graph`), so its test does not use Vue. The
  effectful function is thin and is named `setup`. The build makes
  `use<Module>` from `setup` for the Nuxt auto-imports.
- **The `.vue` file** keeps macros, template refs and one `useX({…})` call,
  where `X` is the module.
- **FFI is typed TypeScript** in `app/ffi/`. Do not write the `.js` file:
  `scripts/purs-ffi-stubs.ts` generates it. Shims and `.d.ts` files are
  generated too, and git ignores them.
- **Doc header** `-- | ## Name` and a paragraph before the module line.
  Doc-comments go into the generated shims.
- **Tests**: `test/Test/<Area>/<Name>.purs`, one for each module, with
  `suite :: Tally -> Effect Unit` (`Tally` is from `Test.Harness`).
  Register the suite in `Test.Main`: the runner fails if you do not.
- **Gate**: `bun run purs:format-check`, `bun run purs:build`,
  `bun run typecheck`, `bun scripts/purs-test.ts`, `bunx eslint .`.
  purs-tidy has 2-space indent and width 100. Do not run a bare
  `spago build`.

`references/evidence.md` has the sources and the traps.
