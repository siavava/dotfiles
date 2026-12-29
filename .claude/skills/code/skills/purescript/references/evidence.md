# Evidence for code:purescript

Read on 2026-12-28: `~/workspace/web/portfolio` (`main`, 5d9dba0), the one
PureScript repository: 92 source files and 80 test files. The owner's
words are from sessions of 2026-08-09 and 2026-09-23 in that project.

| Rule | Source |
|---|---|
| Beside the code it powers | Owner, 2026-08-09: "instead of a separate directory -- can we maintain the nuxt structure". `app/utils/coder/Coder.purs`, `app/components/content/SideNote.purs` |
| Explicit exports, no re-export | All 172 files have an export list. No module re-exports another |
| Pure parts, sub-modules | Owner, 2026-08-09: "refactor long modules into smaller submodules". `app/components/map/interest-map/{Graph,Geometry}.purs` |
| `setup` becomes `use<Module>` | Owner, 2026-08-09: "should still be named setup"; 2026-09-23: "use the setup-export -- composable pattern". 45 modules; `scripts/purs-dts.ts` |
| Typed FFI, generated stubs | Owner, 2026-08-09: "always prefer typed ts files over untyped js files", "have the shims be emitted at build time". `app/ffi/**`, `scripts/purs-ffi-stubs.ts` |
| Doc header | 171 of 172 files. Owner: "better documentation across the boundary" |
| Tests | Owner, 2026-09-23: "as much tests coverage as possible". `test/Test/Harness.purs`, `scripts/purs-test.ts` fails on a suite that is not registered |
| Gate | `package.json` scripts, `.github/workflows/check.yml`, `.tidyrc.json` (`indent 2`, `width 100`) |
| vue-bridge names | Owner: "should just be `Ref`, `onMounted`". `packages/vue-bridge/src/Vue.purs` |

## Not current practice

- README per folder: only the root and `packages/vue-bridge` have one. Add
  one when you add a folder (inference from `code:base`).
- File size: `app/components/layout/Timeline.purs` has 1,320 lines and
  `app/components/map/InterestMap.purs` has 754.
- Width: purs-tidy does not wrap comments or strings. 25 lines are past
  130 columns.

## Traps

From `PURESCRIPT.md` in the repository root (git ignores it, on the owner's
word, and parts of it are out of date):

- No PureScript in `app/pages/` or `app/plugins/`: Nuxt reads the stubs as
  routes or plugins.
- FFI that uses `window` must guard for server rendering.
- After a dependency change, run `bunx spago install`.
- A bare `spago build` writes a stray `output/` folder. The build script
  runs `spago build --pure --output .purs/output`.
- Module names: a component's area folder is not in the name
  (`app/components/bio/IndexPage.purs` is `App.Components.IndexPage`).
