---
name: swift
description: The structure of the owner's Swift code - layers, feature folders, local SwiftPM packages, `Type+Aspect.swift` files, generated bindings, XcodeGen, SwiftLint and tests. Use it BEFORE you add, move or change a type, view, model, package or target in a Swift repository (the iOS app, the Mac app, core's Swift package), and when you review one. Triggers - ".swift", "SwiftUI", "Package.swift", "project.yml", "xcodebuild", "SwiftLint", "Xcode".
---

# Code: Swift

Invoke `code:base` and obey it. The iOS app (`literal-software/ios`) is the
reference for layout. The Mac app is older: copy its tools, not its flat
folders.

```
Packages/DetailDesign/   the look: tokens, type, controls
Packages/DetailModel/    records, protocols, fixtures
Detail/Today/            one folder per feature
  TodayScreen.swift      loads and holds state
  TodaySections.swift    draws
Live/                    the protocols over core
DetailTests/  LiveTests/
```

- **Layers**: design, model, features, live adapter, app shell. A layer
  that two targets use is a local SwiftPM package in `Packages/`.
- **Views read protocols only** (`XProviding`). Fixtures and `LiveX` types
  are behind the same protocols, so a view cannot tell which it has.
- **A feature** is a screen that holds state, an `@Observable @MainActor`
  `XModel`, and small views in their own files. Cut a long body into
  `private var part: some View` or a smaller view.
- **A long type** is split into `Type+Aspect.swift` files, one aspect in
  each. Their shared members cannot be `private`.
- **Access**: `private` by default. `public` only in a package. Do not
  write `internal`.
- **Core**: only the adapter layer calls the generated bindings. Logic
  that two clients need goes to core, not to one client.
- **Project**: `project.yml` is the source and `Detail.xcodeproj` is not
  committed. Run `make project` (`xcodegen generate`) after you add a
  file. Build settings go in `Configs/*.xcconfig`.
- **Tests**: Swift Testing for units, `@Suite("Words") struct XTests` in
  `XTests.swift`, test doubles in their own files. XCTest for UI tests.
- **Gate**: the `Makefile` is the front door. iOS: `make lint`,
  `make test-packages`, `make test-unit`. SwiftLint holds the width at
  100 (warning) and 130 (error); iOS runs it with `--strict`.

Swift 6 mode, complete concurrency checks, `any P` written out, 2-space
indent. `references/evidence.md` has the sources, the traps and the
points where the repositories differ.
