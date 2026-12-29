# Evidence for code:swift

Read at `origin/main` on 2026-12-28: `literal-software/ios` (9f8e5b0),
`literal-software/mac` (5514c949), `literal-software/core` (70eab168).
Memory files are in `~/.claude/projects/-Users-siavava/memory/`.

| Rule | Source |
|---|---|
| Layers, packages | ios `project.yml` and README "Layout"; `Packages/DetailDesign`, `Packages/DetailModel`, `Live/` |
| Views read protocols only | ios README: "Views read data only through `DetailModel`'s protocols"; `Detail/Session/Providers.swift` |
| Feature shape | ios `Detail/Today` (`TodayScreen`, `TodaySections`, `TodayAttentionRows`, `RevisitWrites`); ios #209 split slow views |
| `Type+Aspect.swift` | ios 71 files (`ReaderModel+…` 10, `AppModel+…` 9), core 117 (`KitClient+Tape.swift`, `Bridge+Tape.swift`). mac has none |
| Access | Counts: ios app has 2674 `private`, 0 `public`, 0 written `internal`; packages are `public` |
| Core boundary | design repo `macos/core-boundary.md`: shared functionality "lives in a package both pull in"; only core's `Bridge` imports the bindings |
| XcodeGen, xcconfig | mac and ios `project.yml`, `Configs/Base.xcconfig` (`SWIFT_VERSION = 6.0`, `SWIFT_STRICT_CONCURRENCY = complete`); `detail-mac-parity.md` |
| Tests | Swift Testing in all three; doubles such as ios `CountingLibrary.swift`, mac `RecordingClient.swift` |
| Gate, width | ios `Makefile`, `.swiftlint.yml` (`line_length` 100 / 130) and README "Conventions"; `width-pass-followup.md` |

## Not current practice

- File size: 7 app files in ios and 42 in mac are past 1000 lines. No tool
  checks it. The limit is the owner's goal (`code-file-size-and-tests.md`).
- README per folder: no Swift repository has one. The root README has a
  layout table. Add a folder README when you add a folder (inference from
  `dissect-repo.md` and `vue-code-conventions.md`).
- Test folders are flat, not a mirror of the source folders.

## Repositories differ

- Past 100 columns: ios fails, mac warns and fails past 130, core's Swift
  is not linted.
- State holder: `XModel` in ios; mac has `XModel` and `XStore`.
- Protocol names: `XProviding` or a verb (ios), `XSurface` (core).
- Snapshots: ios writes `snapshots/ios-<surface>-<scheme>-<state>.png`
  with `make snapshots` (ignored by git); mac renders `-snapshot` scenes by
  hand.
- mac `Reader` (130 files) and `Library` (116) are flat. Do not copy this.

## Traps

- `detail-mac-parity.md`: a Mac type that has the name of a core record is
  ambiguous in `DetailTests`. `DetailClient.Name` does not resolve, because
  the module and the protocol have one name.
- `mac-snapshot-compare.md`: import the app defaults again before each
  snapshot scene. Use the `Local` configuration.
- `simctl-shutdown-named.md`: shut down your simulator by name, never `all`.
- `release-proc-macro-strip.md`: a release build of core on this machine
  needs `CARGO_PROFILE_RELEASE_BUILD_OVERRIDE_STRIP=false`.
- ios `STATUS.md`: CI's Xcode reports concurrency errors that the local
  Xcode does not. SwiftLint lints a derived-data folder that is not named
  `DerivedData`.
- ios PR gate (README): the full suite and `make lint` locally, then a
  comment `LOCAL VERIFIED <sha>` … `RESULT: ALL PASS` (`ci-allowance.md`).
