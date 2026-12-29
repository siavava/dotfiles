# Rollout of stacked pull requests

Written on 2026-12-24. Update this file after each step.

## Facts

- With squash, each layer becomes one commit on `main`.
- Reviews and required checks are evaluated against `main`, not against the
  branch below.
- `github.event.pull_request.stack` has a pull request's position, so a workflow
  can skip an expensive job on some layers.
- Our repositories have no required checks, so `/pr:merge` must read each layer's.
- A stack of 3 layers has 3 CI runs. The records of `platform`, `server` and
  `pharos` skip jobs whose inputs passed before, so the rebase after a merge
  should cost little.
- A merge of several layers takes one title and message. GitHub does not say
  what the other layers get, so `/pr:merge` merges one at a time.
- On 2026-12-24, `dissect`, `server`, `pharos`, `platform` and `core` had no
  stack, and the stacks API answered for each.

## Steps

1. **Trial:** link dissect #19 and #21, which already build on each other. Merge
   them with `/pr:merge` once the user approves.
2. **Open points:** answer them from the trial, and correct the two skills.
3. **Other skills:** teach `work:operator` (its brief and `merge-train.sh`) and
   `work:swarm` to use a stack for tasks that depend on each other.
4. **Product repositories:** use a stack for the next feature that needs two or
   more dependent pull requests.
5. **CI, only if the minutes grow:** run the expensive jobs on the lowest open
   layer only. The others get them when they become the lowest.

## Open points

- [ ] Does the rebase after a merge keep the signatures?
- [ ] Does it start CI again on the layers above?
- [ ] Do the records skip that run?
- [ ] Does `delete_branch_on_merge` leave the layer above open and correct?
- [ ] Does `merge-async` use the given title and message for the squash commit?
- [ ] Is the feature a preview, and does it have a plan limit? GitHub's pages do
      not say.

## Sources

- <https://docs.github.com/en/pull-requests/get-started/about-stacked-prs>
- <https://docs.github.com/en/pull-requests/reference/stacked-pull-requests>
- <https://docs.github.com/en/pull-requests/reference/stacked-prs-cli-commands>
- <https://docs.github.com/en/rest/pulls/stacks?apiVersion=2026-03-10>
- <https://docs.github.com/en/rest/pulls/pulls?apiVersion=2026-03-10>
- <https://github.com/github/gh-stack>
