# Change 2 decision measurements

The reference machine was the Chess-Game Codex Cloud Linux environment,
Intel Xeon Platinum 8573C with a two-CPU quota, Node 24.22.3 and tsx.
I measured Normal on `26333ce` before editing search and repeated the same
three fixtures after the change. Run `npx tsx scripts/battle-decisions.ts`
for the current measurements. Each row uses one warm-up and 40 measured
calls in one process. Median and p95 use nearest ranks 20 and 38.
Times are milliseconds from `searchBattle`, excluding worker startup, message
delivery, rendering and the 1,200 ms minimum display time after a player's
battle. That display time overlaps search.

Black moves against a 2 HP white king on e5 and a full queen on c7.
The fixtures use fresh counters, no castling and no en passant, as in
[the baseline](endgame-baseline.md). The first three rows omit route history.

| Black king | Before | Median / p95 (ms) | After | Median / p95 (ms) |
| --- | --- | ---: | --- | ---: |
| a8, 3 HP | b8 | 1.14 / 37.85 | b8 | 9.49 / 20.97 |
| b8, 3 HP | a8 | 1.43 / 7.74 | a8 | 20.61 / 35.03 |
| c8, 15 HP | b8 | 6.51 / 27.35 | b8 | 76.34 / 215.06 |

All new samples completed depth three. Two further runs supplied only the
previous king route, keeping the board and exact repetition history fixed.

- After b8 → a8, Normal chose **a7** (6.64 / 14.02 ms). The original search
  had no route input and returned to b8. All three exits allow the queen to
  defeat the king on 30 of 36 rolls. This changes the route without solving
  the forced exposure.
- After a8 → b8, Normal still chose **a8** (18.95 / 24.59 ms). Only a8
  removes the immediate queen attack. The regression also checks 8 and 12 HP.

The production Chromium worker test recorded one Advanced opening reply at
1,525.9 ms, depth three and 18,103 nodes, with no observed main-thread long
tasks. The 1,500 ms search limit is soft. These narrow fixtures measure
decisions and latency. They do not establish playing strength across games
or timing on slower devices.
