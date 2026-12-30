# Operator scripts

They run on bun 1.4 or later, without a build, and nothing must be installed to
run them. They import the shared code of `packages/common`, four folders up, so
that folder must be there. `bun install` gets the types for
`bun run typecheck`.

| File | Use |
| --- | --- |
| `ledger.ts` | keeps the operator's ledger |
| `check-branch.ts` | checks a branch, and its pull request, before it lands |
| `merge-train.ts` | squash-merges green pull requests one at a time |
| `unpushed.ts` | lists checkouts with something to land |
| `stall.ts` | says whether a sub-session is parked |
| `files-block.ts` | makes the Files block of a pull request body |
| `cloc-refresh.ts` | writes the `.cloc` file of a checkout |
| `link-refs.ts` | makes links of backticked markdown file names |
| `src/` | the modules of these scripts, one job in each |
| `tests/` | the tests; run `bun test` in this folder |

A script without its arguments prints its usage and ends with exit code 2.
`merge-train.ts` ends with 1 there, because its code 2 is a conflict.
