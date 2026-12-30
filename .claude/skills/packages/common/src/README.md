# Modules of @skills/common

Each folder is one module. Code outside a module imports from its barrel,
`index.ts`. The modules have no import cycle.

| Folder | Use |
| --- | --- |
| `checks/` | the one rule for the state of a check |
| `diff/` | the file names and the wide lines of a git diff |
| `files/` | files, paths, the free space and file errors |
| `json/` | JSON files and JSON texts |
| `numbers/` | the numbers that a person gives |
| `output/` | print, hold output, stop with an exit code |
| `process/` | programs with a limit of time, `git` and `gh` |
| `squash/` | the message of a squash commit |
| `testing/` | the helpers of the tests |
| `text/` | lines, words, parts, order and time as text |
| `usage/` | the usage text from the header of an entry file |
