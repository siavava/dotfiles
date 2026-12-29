# Evidence for code:kotlin

Read at `origin/main` on 2026-12-28: `literal-software/android` (301030d0)
and `literal-software/core` `android/detail-core` (70eab168). Memory files
are in `~/.claude/projects/-Users-siavava/memory/`.

| Rule | Source |
|---|---|
| Modules by layer and feature | android `settings.gradle.kts`, README "Modules"; 18 `feature/*` modules |
| Convention plugins, version catalog | `build-logic` (`detail.android.library`, `detail.android.feature`, `detail.kotlin.library`), `gradle/libs.versions.toml` |
| Feature shape | README: "Each feature has a state, a view-model over the `data` interfaces, a stateless screen and one public entry that takes the graph"; `feature/today` |
| Sub-packages | `feature/reader` (13 packages), `feature/editor` (19) |
| Access | Top-level composables: 567 `private`, 452 `internal`, 151 public |
| Dependencies | README: "A feature depends on `design` and `data` and on no other feature; `app` composes them" |
| Source sets | `app/src/live/Backend.kt`, `app/src/fixtures/Backend.kt` |
| Resource prefix | `detail.android.feature` sets `resourcePrefix`; `STATUS.md` "Rules the code follows" |
| Tests | `src/test` per module; `FakeCore.kt`, `Builders.kt`, `PageFixtures.kt` |
| Snapshots | README; `app/src/test/snapshots` (205 references), `:app:verifyRoborazziDebug` in `check.yml` |
| Gate, width | `STATUS.md` full local gate; `.editorconfig` (`max_line_length = 100`, `ktlint_code_style = android_studio`); `check.yml` |

## The code differs

- Feature to feature: the README forbids it, but 8 such dependencies exist
  (for example `reader` on `chat` and `editor`), with no cycle. For a new
  one, move the shared part to `data` or `design`, or ask the owner.
- File size: 6 main files are past 1000 lines, mostly `client/…/LiveX.kt`.
  No tool checks it.
- README per folder: none. The root README has a module table, and it is
  out of date. Add a folder README when you add a module (inference).
- Tests of `client`, `feature/plan` and `feature/editor` are flat.
- Width: android stops at 100. The owner's general rule permits a rare
  line up to 130.
- core's `android/` module has 2-space indent and no ktlint.

## Traps

From `detail-android-app.md`:

- A gate without `ktlintCheck` let a pull request break `main`.
- "building on fixtures" in the Gradle log means that core was not built.
- Toolchain: AGP with built-in Kotlin (no `kotlin.android` plugin),
  Compose that needs `compileSdk` 37.1. Read the `-sources.jar` for current
  signatures, because several remembered APIs are deprecated.
- A Robolectric snapshot has no system bars.
- The note gives `app/build/snapshots` for the images. The references are
  now in `app/src/test/snapshots`.
