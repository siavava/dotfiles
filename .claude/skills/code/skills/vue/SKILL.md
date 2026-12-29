---
name: vue
description: The structure every Vue or Nuxt repository follows - atomic components, composables, utils, scoped styles, auto-imports and lint. Use it BEFORE you add, move or change a component, composable, util or style in a Vue or Nuxt repository, and when you set up or review one. Triggers - ".vue", "Nuxt", "composable", "component", "sass", "auto-import".
---

# Vue and Nuxt structure

Invoke `code:base` and obey it.

The coming-soon site (`~/workspace/literal/coming-soon`) is the reference.
The personal blog, `literal-blog` and the `platform` repo of the `detail`
product have the same structure.

- **Components** are atomic. A component does one thing. Build a larger one
  from smaller ones.
- **Stateful logic** that is long or shared goes in a composable
  (`useThing`), not in a component's script.
- **Stateless logic** that is long or shared goes in utils, as pure
  functions and data.
- **Styles** are scoped to the component that uses them. A style that
  several components share goes in `@/styles/<something>.sass` as a mixin.
  `@use` that file from the scoped block.
- **Grouping**: related components, composables and utils go in
  subdirectories. Set `pathPrefix: false` for component names when it
  helps. Give a util folder an `index.ts` barrel.
- **Auto-imports**: `imports.dirs` covers `~/composables/**`, `~/utils/*`
  and `~/utils/*/index.ts`. App code does not import composables or utils
  by path.
- **Domain logic** goes in `app/lib/<area>/`, with a README table in each
  folder. App code imports it by path.
- **Workspace packages** (`packages/*`) are grouped by concern, export
  through subpaths in `package.json`, and never import the app. A package
  has its own tests and README.
- **Lint**: eslint and markdownlint pass before you report a change done.
  If a repo has no eslint, markdownlint or line-length check, set up the
  missing ones as coming-soon has them.

`references/evidence.md` has the sources and more of the user's Vue rules:
function length, `provide`/`inject`, `useTemplateRef` and `shallowRef`.
