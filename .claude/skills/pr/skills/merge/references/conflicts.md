# Conflicts and generated files

- **Lockfiles, snapshots, codegen:** regenerate them with the repo's own
  command. Never merge them by hand.
- **Inventories** (`.cloc`, counts): do not regenerate them. Take them off the
  branch ([inventories.md](inventories.md)).
- **Mechanical conflicts:** resolve them. If a conflict needs a decision about
  what the code should do, ask the user.
