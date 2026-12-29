# Dependabot config changes

Edit `.github/dependabot.yml` in the user's checkout. Leave it uncommitted unless
the user asked for a commit. Make that commit under the user's identity, not the
bot's.

- `schedule.interval: monthly`, because weekly is too often for a personal repo.
- A `groups` entry with `update-types: ["major"]` merges all majors as one PR. One
  unsupported major then blocks the group until an ignore removes it.
- Groups match in order: put toolchain groups (compilers, formatters) above a
  catch-all `patterns: ["*"]`.
