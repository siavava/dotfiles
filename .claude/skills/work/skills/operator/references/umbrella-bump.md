# Umbrella bump

1. Move each submodule to its merged sha on `main`, never the PR head. Fetch by
   the full sha (`gh api repos/<owner>/<repo>/commits/<branch> --jq .sha`): a
   short one fails on a `--depth 1` fetch with "couldn't find remote ref".
2. Run every contract target in the Makefile. Say which is red and why. If the
   wire contract is red after a server bump, a core PR syncs core's wire crate. A
   cli PR moves cli's pin. Then one umbrella commit bumps both.
3. Run `make cloc`. Restore any submodule `.cloc` it changed (such as
   `e2e/.cloc`). Commit only the umbrella's roll-up and the gitlinks.
4. Make one signed commit (`(update): bump platform to <sha>, server to <sha>`)
   and push `main`. If the push is denied as a production deploy, keep the commit,
   report the sha and the command, and stop.
5. Watch the deploy and contracts runs in the background, with a time limit
   (`gh run watch <run>`, exit 0). The deploy log's `image: …:sha-<commit>` must
   match the pushed sha, and `curl -s -o /dev/null -w '%{http_code}'` on the live
   app must print 200.
6. If the bump holds a migration, say that the migration must be reverted before
   a binary rollback.
