# The `literal-software` repos

| Repo | CI checks on a full run |
|---|---|
| `platform` (Nuxt) | 10, or 5 on an inventory-only PR |
| `server` (Rust) | 13 |
| `core` (Rust + Swift bindings) | 2 |
| `cli` | 9, with release legs skipped |
| `mac` | no CI |
| `detail` (umbrella) | `contract.yml` on every push, Fly deploy on `main` to `detail.computer` |

Worktrees: `<project>/.claude/worktrees/<name>/`, with the product checkout nested
as `platform/`, `server/`, `core/` and so on.
