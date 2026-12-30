# @skills/common/testing

The helpers of the tests. No script imports this module.

| File | Use |
| --- | --- |
| `index.ts` | the barrel: import only from here |
| `folders.ts` | temporary folders, and the files that changed in one |
| `programs.ts` | runs a program and returns its exit code and its output |
| `signed-git.ts` | git with a throwaway signing key |
| `stand-ins.ts` | puts a program, or a stand-in for `gh`, on `PATH` |
| `gh-answers.ts` | a stand-in for `gh` that gives prepared answers |
| `gh-pulls.ts` | a stand-in for `gh` that keeps and merges pull requests |
