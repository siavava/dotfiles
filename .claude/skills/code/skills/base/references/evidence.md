# Evidence for code:base

Memory files are in `~/.claude/projects/-Users-siavava/memory/`.

| Rule | Source |
|---|---|
| Atomic modules, features composed from small parts, shared logic once | Owner, 2026-12-21, in `code-file-size-and-tests.md`: "each module should be very clear and atomic, then compose them". Owner, 2026-12-28: "atomic modules, composed together, instead of a large folder with many files" |
| Sub-folders by concern | The same two statements. `vue-code-conventions.md`: group by concern in sub-directories. `dissect-repo.md`: nested modules |
| Narrow visibility | `dissect-repo.md`: "nested modules with narrow visibility" |
| 700 lines, 1000 at worst | `code-file-size-and-tests.md`, the owner's words |
| Do not make a long file longer | Inference. pharos caps the files that are past the limit (`pharos-gate-notes.md`: "capped files cannot grow") |
| Short functions, named steps | `code-file-size-and-tests.md`, `vue-code-conventions.md` (under about 40 lines), `prose-bench-code-style.md` ("avoid awkwardly long functions") |
| Tests in their own files | `code-file-size-and-tests.md`, `dissect-repo.md` |
| README per folder | `dissect-repo.md`, `vue-code-conventions.md`. Not yet done in the Swift and Kotlin repositories: they have a layout table in the root README |
| Doc-comments only | `no-narration-comments.md`. prose-bench differs, see `code:python` |
| Width 80 / 100 / 130, held by the linter | `~/.claude/CLAUDE.md` "Code layout", `width-pass-followup.md` |
| Generated code apart, own commit | `~/.claude/skills/work/skills/subsession/SKILL.md` "Commits"; core's `.gitattributes` and binding check |
| Gate with CI's commands and toolchain | `rust-gate-toolchain.md`, `detail-android-app.md` (a gate without `ktlintCheck` broke `main`) |
| Change only what the task needs | `visual-fix-minimal.md` states it for visual work. For code it is an inference |
