---
name: rust
description: The structure of the user's Rust code - nested modules with one job, private children re-exported by name, unit tests in a tests/ folder beside the code, a README per folder, wire crates, typed errors, rustfmt and clippy gates. Use it BEFORE you add, move, split or change a module, crate or test in a Rust repository (dissect, pharos, the detail server, core, cli, the web api), and when you review one. Triggers - ".rs", "Cargo.toml", "crate", "mod.rs", "cargo clippy", "cargo fmt", "inline tests", "module-gate".
---

# Code: Rust

Invoke `code:base` and obey it. `~/workspace/dissect` is the reference for
layout. pharos (`~/workspace/literal/pharos`) has the fullest written rules
(`docs/design/architecture.md`, "Module design") and a gate for them.

The names in this tree are examples from dissect.

```
src/lib.rs               //! map of the modules, private `mod` lines
src/compile/
  README.md              one line for each file
  mod.rs                 private children, `pub(crate) use` by name
  unit.rs
  build/mod.rs           lists the steps, calls a child for each
  build/prune.rs
  build/tests/prune.rs   the unit tests of prune.rs
tests/commands/          whole-program tests, support.rs
```

- **Module header.** The `//!` line of a module states its job in one
  sentence. A feature module lists the steps and calls a module for each.
- **Children are private.** The parent re-exports by name
  (`pub(crate) use child::Thing`). No glob re-export. Use the narrowest
  visibility: private, `pub(super)`, `pub(in path)`, `pub(crate)`.
- **`lib.rs` is the map**: a `//!` and the module list. `main.rs` only
  starts the library.
- **Unit tests** are never an inline `mod tests { … }`. Use the form that
  the repo has:
  - dissect: the body is in `tests/name.rs`, and `name.rs` has
    `#[cfg(test)] #[path = "tests/name.rs"] mod tests;`.
  - pharos: `name/tests.rs`.
  - A new repo: the dissect form, with `mod.rs` as each folder's module file.
- **Tests of public behaviour** go in the top `tests/`, grouped by domain,
  with shared helpers in `support.rs`.
- **Functions**: 50 lines at most in dissect, 60 in pharos, held by
  clippy's `too_many_lines`.
- **Crates**: shared shapes go in a `wire` crate that has no I/O.
  Dependencies point one way. A library has a typed `<Domain>Error` near
  its code. `anyhow` is for programs and tools.
- **Format**: rustfmt with `tab_spaces = 2` and `max_width` 80 or 100, as
  the repo has it. Edition 2024.
- **Gate**: `cargo +stable fmt --check`, then
  `cargo +stable clippy --all-targets --all-features -- -D warnings`, then
  the tests. In pharos: `cargo xtask check`.

`references/evidence.md` has the sources, the differences between the repos
and the traps (the pharos module gate, target folders, release builds).
