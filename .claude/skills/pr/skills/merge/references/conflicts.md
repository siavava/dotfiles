# Conflicts and generated files

- **Lockfiles, snapshots, codegen:** regenerate with the repo's own command.
  Never merge them by hand.
- **Inventories** (`.cloc`, counts): do not regenerate. Take them off the
  branch ([inventories.md](inventories.md)).
- **Mechanical conflicts:** resolve them. Ask when one needs a decision about
  what the code should do.
