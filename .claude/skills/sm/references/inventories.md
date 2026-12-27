# Inventories

Refresh an inventory once per batch, never in each pull request.

**Before the first merge**, take it off every branch: remove the commit that
only refreshed it, or run `git checkout origin/<base> -- <file>` and commit.

**After the last merge**, before any parent bump, run the repo's own command
on the base branch. Make one commit, under the identity that the user's
CLAUDE.md gives generated files. Land it the way the repo lands changes: a
small pull request merged under sm's rules, or a direct push.
