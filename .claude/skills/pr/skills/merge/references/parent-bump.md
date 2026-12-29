# Bump a parent repo

For each parent repo:

1. In the submodule, fetch `origin <base>` and check out the merge sha.
2. Make one commit for all the repos merged in this run, in the parent's
   style, naming each repo and its short sha.
3. If the push deploys and the user did not ask for the bump, say so before
   you push.
4. Deliver the commit the way the parent takes changes: a PR or a direct push.
5. Report the parent's run or deploy.
