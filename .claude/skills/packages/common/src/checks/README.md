# @skills/common/checks

The one rule for the state of a check. The name of a check never decides.

| File | Use |
| --- | --- |
| `index.ts` | the barrel: import only from here |
| `state.ts` | green, red or pending, for one result |
| `newest.ts` | the newest result of each name; of the same start, the worst |
| `count.ts` | the number of checks for each state |
