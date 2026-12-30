# Deps scripts

They run on bun 1.4 or later, and nothing must be installed to run them. They
import the shared code of `packages/common`, four folders up, so that folder
must be there. `bun install` gets the types for `bun run typecheck`.

| File | Use |
| --- | --- |
| `merge-loop.ts` | merges Dependabot pull requests one at a time |
| `src/` | the modules of the script |
| `tests/` | the tests; run `bun test` in this folder |
