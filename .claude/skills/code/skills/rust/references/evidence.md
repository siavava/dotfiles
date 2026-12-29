# Evidence for code:rust

Read at `origin/main` on 2026-12-28: `~/workspace/dissect`,
`~/workspace/literal/pharos`, `~/workspace/literal/detail/{server,core,cli}`
and `~/workspace/web/api`. Memory files are in
`~/.claude/projects/-Users-siavava/memory/`.

| Rule | Source |
|---|---|
| One job, `//!` line | pharos `docs/design/architecture.md` "Module design": one sentence with no "and". Over 90% of files in all six repositories start with `//!` |
| Feature module lists the steps | pharos "Module design"; dissect `src/compile/build/mod.rs` |
| Private children, re-export by name | dissect `src/project/mod.rs`; `dissect-repo.md`: "nested modules with narrow visibility" |
| `lib.rs` is the map | dissect `src/lib.rs`, `src/main.rs`; cli `main.rs` |
| No inline test bodies | `code-file-size-and-tests.md` (the owner's words); pharos gate step `inline-tests`. Of 807 files added to server, core and cli since 2026-12-15, none has one |
| `tests/name.rs` with `#[path]` | `dissect-repo.md` (the layout the owner asked for), dissect `src/README.md` |
| Top `tests/` by domain | dissect `tests/commands/` with `support.rs` |
| README per folder | dissect has 60, and `tests/readmes.rs` fails when a file is not named |
| Function size | dissect `clippy.toml` (`too-many-lines-threshold = 50`), pharos 60 |
| `wire` crate, one-way layers | server, pharos, core; pharos `cargo xtask deps` |
| Errors | pharos `PharosError`; server and api have one enum for each domain; dissect, a program, uses `anyhow` |
| Format | `rustfmt.toml` in all six: `tab_spaces = 2`; `max_width` 80 (dissect, api) or 100 (pharos, server, cli) |
| Gate | dissect `ci.yml`; `rust-gate-toolchain.md` (local nightly passed a lint that CI's stable denied) |

"In a new repository use the dissect form" is an inference: dissect is the
newest layout, and the owner asked for it by name.

## Repositories differ

| Point | Difference |
|---|---|
| Folder module file | dissect and api: `mod.rs`. pharos: `name.rs` + `name/`. server, core, cli: both |
| Unit tests | dissect `tests/<file>.rs`; pharos `<file>/tests.rs`; core also `<file>_tests.rs`. Inline bodies remain in core (about 176), server (70), pharos (62, listed), cli (61) |
| README per folder | Only dissect. api has one for each layer. core and cli: root only |
| Files past 700 / 1000 lines | dissect 0 / 0, api 3 / 1, cli 11 / 5, pharos 36 / 22, core 85 / 43, server 87 / 43 |
| Visibility | server has `pub mod` and 386 glob re-exports. Do not copy this |
| Lint settings | dissect: `[lints]` in `Cargo.toml`. pharos, core, cli: attributes in the crate root |
| Gate command | pharos `cargo xtask check`; server and api `make`; the others in the workflow |

## Traps

- **pharos module gate** (`xtask/src/module_gate.rs`): a file past 700
  lines, an inline test body, or a line past 100 columns fails unless the
  crate's `module-gate.toml` lists it. A list can only shrink, and an entry
  must equal the tree. `cargo xtask module-gate --write` adds a
  `statements.rs` entry that you must remove (`pharos-gate-notes.md`).
- `shared-cargo-target-unsafe.md`: give each worktree its own target
  folder for a gate. A shared one reuses stale artifacts.
- `release-proc-macro-strip.md`: a release build of core on this machine
  needs `CARGO_PROFILE_RELEASE_BUILD_OVERRIDE_STRIP=false`.
- `server-worktree-core-worktree.md`: a new server worktree shows all
  files deleted until `core.worktree` is set.
- `dissect-repo.md`: dissect is public. Put no name from a private
  repository in its code, text or logs.
- The server README says that `src/` has no `#[cfg(test)]` code. That is
  not correct.
