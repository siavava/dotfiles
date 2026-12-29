# Evidence for code:vue

Memory files are in `~/.claude/projects/-Users-siavava/memory/`.

| Rule | Source |
|---|---|
| Atomic components, composables, utils, scoped styles, grouping, auto-imports, lint | The skill as the owner wrote it; `vue-code-conventions.md` (2026-10-31); `~/workspace/literal/coming-soon` |
| `app/lib/<area>/` by path, README tables | `vue-code-conventions.md`; the platform repository's `app/lib` |
| Workspace packages | `vue-code-conventions.md`: "grouped by concern, with barrels as their export surfaces"; `platform/packages` (8) and `web/shared/packages` (12) |

## More rules from `vue-code-conventions.md`

- Functions under about 40 lines that read as named steps.
- No prop drilling: `provide`/`inject` with a typed `InjectionKey` and a
  `provideX()`/`useX()` pair, or Pinia.
- `useTemplateRef("key")` for element refs.
- `shallowRef` before `ref`.
- Each folder has a README table in the form of
  `web/blog/app/composables/*/README.md`.

## Repositories differ

- Root barrel: `web/shared` always has one. The platform's `ai`, `text`
  and `memory` packages have none, and `packages/ai` forbids it.
- Width: `@stylistic/max-len` at 100 in the platform (`width-pass-followup.md`).
  `web/shared` has it off.
- File size: the platform has 33 non-test TypeScript files past 700 lines,
  and `server/utils` has 92 files in one folder. Do not copy this.

There is no `code:typescript`. TypeScript outside Vue components is in the
Nuxt repositories and in their packages, which this skill covers. The
`e2e` repository is one test harness with its own layout.
