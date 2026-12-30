# Modules of the operator scripts

Code outside a module imports from its barrel, `index.ts`, by the name `#<module>`:

```ts
import { Ledger } from '#ledger'
```

Bun and `tsc` find the barrel by `imports` in `package.json`. To add a module,
add its line to `imports` and to `exports` there. The code that is not about
the operator is in `packages/common`: import it from `@skills/common/<module>`.

| Folder | Use |
| --- | --- |
| `check-branch/` | the checks of a branch, and of its pull request |
| `cloc/` | the `.cloc` file of a checkout |
| `files-block/` | the Files block of a pull request body |
| `folder/` | the working folder of a script |
| `ledger/` | the operator's ledger |
| `link-refs/` | the links in place of backticked markdown file names |
| `merge-train/` | the merge of pull requests, one at a time |
| `paths/` | paths as text, without a look at the disk |
| `stall/` | the stall check of a session |
| `unpushed/` | the checkouts below a folder, and what they have to land |
