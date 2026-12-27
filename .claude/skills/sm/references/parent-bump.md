# Bump a parent repository

For each parent:

1. In the submodule, fetch `origin <base>` and check out the merge sha.
2. Make one commit for all the repos merged in this run, in the parent's
   style, naming each repo and its short sha.
3. Land it the way the parent lands changes: a pull request or a direct push.
   If the push deploys and the user did not ask for the bump, say so first.
4. Report the parent's run or deploy.
