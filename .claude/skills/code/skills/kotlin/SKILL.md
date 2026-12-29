---
name: kotlin
description: The structure of the user's Kotlin and Android code - one Gradle module per feature, Route/Screen/UiState/ViewModel, internal by default, fixtures behind the data interfaces, ktlint and Roborazzi snapshots. Use it BEFORE you add, move or change a module, screen, view-model, resource or Gradle file in a Kotlin repository (the Android app, core's Android module), and when you review one. Triggers - ".kt", ".kts", "Compose", "Gradle", "ktlint", "Android", "Roborazzi".
---

# Code: Kotlin

Invoke `code:base` and obey it. The Android app (`literal-software/android`)
is the reference, and `feature/today` is its model feature. "Core" is
`literal-software/core`, the package that the clients share.

The names in this tree are examples from the Android app. In the rules, `X`
is the name of the feature or type.

```
design/            tokens, type, primitives
data/              interfaces, models, fixture/ (plain JVM Kotlin)
client/            LiveX: the interfaces over core
feature/today/     TodayRoute  TodayScreen  TodayContent
                   DueSection … TodayUiState  TodayViewModel
app/               shell; src/live and src/fixtures pick the backend
build-logic/       convention plugins
```

- **One Gradle module per feature.** Its `build.gradle.kts` has only a
  convention plugin id (`detail.android.feature`), a namespace and extra
  dependencies. Versions go in `gradle/libs.versions.toml`.
- **A feature** is a public `XRoute` that takes the graph (`DetailGraph`,
  the object that holds the `data` interfaces), a stateless `XScreen`
  (state and lambdas), an `@Immutable` `XUiState`, an `XViewModel` over
  the `data` interfaces, and sections and rows in their own files.
- **A large feature** is split into sub-packages that are named for the
  part (`reader/margin`, `reader/page`).
- **Access**: `internal` on all that is not the feature's entry, `private`
  on a file's helpers.
- **Dependencies**: a feature depends on `design` and `data`, and on no
  other feature. `app` composes the features. `data` is JVM-only and cannot
  use Android.
- **Live or fixtures** is a source set of `app`, not a flag in code. Only
  `client` calls core's generated bindings.
- **Resources** have the module's prefix (`today_…`). Split strings into
  `strings_<part>.xml`.
- **Tests** are in `src/test`, in the package of the code, as `XTest.kt`
  with a method name that states the behaviour. Fakes and builders have
  their own files.
- **Snapshots**: for a new state, add a `Shot` (a data class that names
  the state) to the `*Shots.kt` file of its area in `app/src/test`. The
  Roborazzi references that changed are generated files: commit them
  apart from the code.
- **Gate**: `./gradlew build ktlintCheck lintDebug :app:verifyRoborazziDebug`.
  ktlint (`android_studio` style) fails a line past 100 columns. Indent is
  4 spaces, with trailing commas.

`references/evidence.md` has the sources, the traps and the points where
the code differs from these rules.
