# Inventories

An inventory is a generated file such as `.cloc` or a line or file count.
Refresh it once per batch of merges, never in each PR.

**Before the first merge**, take it off every PR branch: remove the commit that
only refreshed it, or run `git checkout origin/<base> -- <file>` and commit.

**After the last merge**, before any parent bump, run the repo's own command
on the base branch. Make one commit, under the identity that the user's
CLAUDE.md gives generated files. Deliver the commit the way the repo takes
changes: a small PR merged under the rules of `pr:merge`, or a direct push.
