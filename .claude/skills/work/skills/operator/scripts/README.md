# Operator scripts

They run on bun, without a build. `bun install` gets the types for
`bun run typecheck`. The scripts do not need it.

- `ledger.ts`: keeps the operator's ledger.
- `check-branch.ts`: checks a branch, and its pull request, before it lands.
- `merge-train.ts`: squash-merges green pull requests one at a time.
- `unpushed.ts`: lists checkouts with something to land.
- `stall.ts`: says whether a sub-session is parked.
- `files-block.ts`: makes the Files block of a pull request body.
- `cloc-refresh.ts`: writes the `.cloc` file of a checkout.
- `link-refs.ts`: makes links of backticked markdown file names.
- `lib/`: shared code, one concern in each file.
- `test/`: the tests. Run `bun test` in this folder.
