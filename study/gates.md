# Mode validation record

The initial checkout gated the pilot to computer play. The local undo hook assumed a Black turn meant a computer reply. Local saves rejected courts. Standard online requests accepted a move or draw claim only, and the public view omitted court state. Reusing those interfaces unchanged would have lost the acting player's decision.

## Gate sequence

1. **Hot seat** passed the focused [reducer test](../tests/unit/hotseat.test.ts) before the local switch was connected. White moves, Black must decide, then Black moves and White decides. The test rejects a premature move, wrong owner, duplicate and obsolete revision. It undoes across the White choice, restores the start of Black's turn with a fresh revision, plays a replacement and checks the replay. The hook now performs a second undo only in computer play. Local saves accept an all-pilot timeline and still reject mixed histories.
2. **Online authority** passed the [signed HTTP sequence](../tests/e2e/sync.spec.ts) and 14 pre-existing MongoDB integration tests before the online creation control was connected. The first HTTP gate inserted an isolated pilot state into a standard invitation while creation remained off. Both clients read it through their normal guest sessions. After enabling opt-in creation the final HTTP test creates a pilot invite directly. Only the starting board is replaced for repeatable combat. No request can set the dice, private target, side, or reducer revision.
3. **Browser confirmation** passed separate [local and two-profile scenarios](../tests/e2e/recovery.spec.ts) after connecting the controls. The checkbox starts off. The invited player explicitly accepts the pilot. The Black player reloads before deciding and again with leave in force. White has no Black choice control. Local Undo returns to Black's prompt. Online Undo is disabled. A final king defeat reaches Game Over. Existing keyboard, touch, accessibility, save, retry, promotion and computer tests remain in the suite.

## Authoritative trace

The HTTP gate uses Playwright request contexts with separate signed cookies, a third non-player, Next production routes and a real temporary MongoDB started by MongoMemoryServer. It is a scripted two-client simulation. The browser gate uses separate Chromium contexts. Touch and viewport tests emulate devices. No production database, real network partition, physical phone or human observations are represented.

| Version | Commit | Evidence |
|---|---|---|
| 1–3 | Create, install seeded fixture, join | Empty legacy join rejected for pilot. Explicit v1 join succeeds. |
| 4 | White pawn attacks b8 and promotes | Injected dice and missing promotion rejected. Private pawn ID retained. Both views show former pawn and Rookbreaker. |
| 5 | Black grants leave | Move before choice, wrong player, spectator, stale version, altered encounter, invalid option and supplied side fail. Concurrent identical submissions yield one duplicate. Changing the option under the same receipt fails. Still Black's move. |
| 6 | Black king moves to f8 | One friendly action remains. Replaying the original promotion request acknowledges the receipt. |
| 7 | White queen defeats the king | Identical retry does not roll again. Late Black move rejected. Victory is the final event with no prompt. Journal dice counts are 2, 0, 0, 2. |

Each synchronization check fetches both public states, compares versions and complete state, checks private fields and reconstructs the stored game via replay. A separate [White Guard case](../tests/integration/online.test.ts) checks that a protected knight takes 3 damage on an 8 against 4 attack, survives at 1 HP, and loses the effect. Both players see the same event and updated history. Standard clients still send empty create/join bodies. A client unable to play the pilot cannot take its open Black seat. There is no online undo or migration of existing games.

## Commands

The supplied MongoDB binary reports 8.0.40. MongoMemoryServer requested 8.2.6 and explicitly used the system binary. Playwright's downloaded browser cache was absent, so the config accepts an optional CHESS_CHROMIUM executable path. This run used Debian Chromium 156.0.8078.79. Without the override normal Playwright browser selection applies.

```bash
export MONGOMS_SYSTEM_BINARY=/workspace/mongod CHESS_CHROMIUM=/usr/bin/chromium
node_modules/.bin/vitest run tests/unit/hotseat.test.ts
npm run build
npm run test:e2e -- sync.spec.ts
node_modules/.bin/vitest run tests/integration/online.test.ts
npm run build
npm run test:e2e -- --grep 'owns the pilot'
npm test
npm run lint
npm run typecheck
npm run format:check
npm run build
npm run test:e2e
```

All test database URLs are supplied by the test harness. The full browser run starts a fresh service on localhost port 3100. The production build is local only. A passed gate supports review of the opt-in branch. It does not authorize release or demonstrate that the pilot improves play.

## Final run

All commands exited successfully. No test needed a retry or an increased timeout. The focused checks were repeated by the full suite with the opt-in controls enabled. The initial browser-cache inventory failed because the Playwright cache did not exist. The installed Chromium executable resolved that setup issue. Next 15 reports that next lint is deprecated. No ESLint warnings or errors were reported.

| Check | Observed result |
|---|---|
| Vitest | 88 tests across 11 files passed, including the two-player database cases and replay pins |
| ESLint, TypeScript, Prettier | All passed |
| Next 15.5.29 production build | Compiled, checked types and generated 6 of 6 static pages |
| Playwright | 41 of 41 passed in 3.2 minutes, one worker |

[Selected final command output](validation.txt) includes every browser case. The setup warnings about the MongoDB version, browser choice and lint deprecation are documented above.

## Study verification

The simulation completed successfully. The replay verifier ran against consecutive JSONL slices of 1,200, 600 and 600 games. Concatenating the slices matched the original file byte for byte. Replay counts were 96,984 / 45,903 / 49,016 plies and 115 / 55 / 57 choices, totaling **191,903 plies and 227 choices**. The final polling shell reported status 1 after printing the successful third batch counts. A direct rerun of `node_modules/.bin/tsx scripts/verifyStudy.ts /tmp/third.jsonl` returned status 0 with identical counts. The wrapper status was not counted as a game result. The compressed archive also matched the original bytes on decompression. The 48-game repeatability check is described in [the method](method.md).
