# Merge a stack

A merge of one layer also merges every open layer below it, red ones
included. So merge one layer at a time, from the bottom:

1. Check that the layer is the lowest open one, approved by the user, and
   green.
2. Merge it. The answer has the merge id in `details.uuid`:

   ```bash
   gh api -X PUT repos/{owner}/{repo}/pulls/<n>/merge-async \
     -f merge_method=squash -f merge_action=direct_merge -f sha=<sha> \
     -f commit_title="<title> (#<n>)" -f commit_message="<one paragraph>"
   ```

3. Poll until `status` is `merged` or `failed`, for at most 5 minutes:

   ```bash
   gh api repos/{owner}/{repo}/pulls/<n>/merge-async/<uuid>
   ```

   On `failed`, report its message. Do not try another way to merge.
4. GitHub rebases the next layer onto the base. Check its new head and base
   (`gh pr view <next> --json headRefOid,baseRefName`). If the `gh stack`
   extension is installed, run `gh stack sync`.
5. Wait for the checks on the new head (sm step 3), then repeat. Stop below
   the first layer that is red or not approved.
