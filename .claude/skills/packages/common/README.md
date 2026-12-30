# @skills/common

The code that the scripts of more than one skill use. The swarm, operator and
deps scripts import it. Do not write a second copy of a function that is here.

| Folder | Use |
| --- | --- |
| `src/` | the modules, each with a barrel and a README |
| `tests/` | the tests, one folder for each module |

## Import a module

```ts
import { runMain, terminal } from '@skills/common/output'
```

Bun and `tsc` find the module by the `paths` of `tsconfig.json`. The
`tsconfig.json` of each scripts folder extends the one in this folder:

```json
{
  "extends": "../../../../packages/common/tsconfig.json",
  "include": ["**/*.ts"],
  "exclude": ["node_modules"]
}
```

A fresh clone needs only `bun` 1.4 or later. Nothing must be installed to run a
script, but this folder must stay at its place beside the skills. `bun install`
gets the types that `bun run typecheck` needs.

To add a module, make `src/<module>/index.ts` with named exports, add its line
to `exports` in `package.json`, and add its tests in `tests/<module>/`.

## Tests

```sh
bun install --frozen-lockfile
bun test
bun run typecheck
```
