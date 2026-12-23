# Battle Chess endgame baseline

The baseline uses Git revision `3c7ff222486c5e9b6ce61525737605987795f47d`
from `main`, with ruleset `battle-v1` and configuration `2026-11-10.2`.
The playtested deployment's revision is unverified. The fixtures reconstruct
only the positions observed in the playtest. They start with no castling or
en passant and fresh counters, since the earlier game history is unavailable.

## Combat replay

The four fixed roll pairs reproduce Black's king HP of 15, 12, 8, 3, and 0.
The queen stays on c7 after each wound and advances to b8 on the last attack.
The last hit applies 4 damage against 3 remaining HP, with the battle display
holding at 0 HP. The reducer records one victory and rejects a late Black reply
without drawing another die. The computer-turn hook separately gates work on an
active game and drops stale replies when its turn is cancelled.

The rook attack from d1 to e1 totals 10 against 9 and deals 3 damage under the
minimum-hit rule in `lib/battle/stats.ts`. The same rule gives a queen attacking a
3 HP king 30/36 chances to defeat, 0/36 chances to wound, and 6/36 chances to
be repelled. The preview and the reducer agree for all 36 pairs. The pawn
attack from e5 to f6 ties at 8, so the pawn takes 1 HP and stays on e5.

## Normal's defensive choices

The table enumerates Black's legal replies at each distinct stage. Repeated
rows share the same candidates when White alternates e5 and d5. “Loss” is the
probability that Black's king falls on its move or on White's strongest
immediate reply after each possible outcome. “HP lost” includes repel cost and
White's reply, capped at the HP available. “Unexposed” means White cannot attack
the king immediately after the action. These are one-reply measurements using
the live rules, separate from Normal's depth-three search scores.

| Black position | Black action | Loss | Expected Black HP lost | Unexposed |
| --- | --- | ---: | ---: | --- |
| c8, 15 HP, after Qb6–c7 | b8, d8, b7, or d7 | 0% | 3.47 | No |
| c8, 15 HP | Attack c7 | 0% | 3.75 | No |
| b8, 12 HP | a8 | 0% | 0 | Yes |
| b8, 12 HP | c8, a7, or b7 | 0% | 3.47 | No |
| b8, 12 HP | Attack c7 | 0% | 3.75 | No |
| a8, 12 HP | b8, a7, or b7 | 0% | 3.47 | No |
| b8, 8 HP | a8 | 0% | 0 | Yes |
| b8, 8 HP | c8, a7, or b7 | 2.78% | 3.47 | No |
| b8, 8 HP | Attack c7 | 4.32% | 3.74 | No |
| a8, 8 HP | b8, a7, or b7 | 2.78% | 3.47 | No |
| b8, 3 HP | a8 | 0% | 0 | Yes |
| b8, 3 HP | c8, a7, or b7 | 83.33% | 2.50 | No |
| b8, 3 HP | Attack c7 | 83.33% | 2.55 | No |
| a8, 3 HP | b8, a7, or b7 | 83.33% | 2.50 | No |

The corner replay uses Normal for Black and the scripted moves and rolls for
White. Normal reached depth three at each decision. It chose b8 after Qb6–c7
in the earlier position, a8 after each hit, and b8 after each waiting move.
The earlier c8 king's four quiet moves all allow the same immediate reply
damage. Any counterattack on c7 can wound the full-health queen, averaging
2.72 damage, while leaving it able to attack on White's turn.

Retreat to a8 is the only move from b8 that avoids an immediate attack. After
White waits, all three moves from a8 expose the king to the same immediate
combat odds. Those results establish forced exposure in the corner. They do
not establish whether another move before Qb6–c7 could have avoided it, or
whether an equally exposed route is better over a longer search.

## Existing implementation

- Movement and move generation live in `lib/battle/moves.ts`. The shared
  reducer in `lib/battle/resolve.ts` handles combat, promotion, victory, and
  history. `lib/battle/stats.ts` supplies both damage and preview odds.
- `lib/battle/search.ts` already weights attacks by dice odds and groups
  wounds using average damage. `hooks/useComputerTurn.ts` runs it in a worker
  with difficulty budgets, cancellation, and a legal fallback.
- `components/chess/BattlePanel.tsx` already shows defeat, wound, and repel odds
  and the last battle. `hooks/localSave.ts` and `lib/game/validation.ts` handle
  saved games locally. The seeded replay test pins reducer and public output.
- The earlier politics system was removed when Battle Chess replaced it, as
  documented in `docs/battle-rules.md`. The current code has no active
  encounter, morale, loyalty, or progression prompts to enable.

The baseline adds tests without changing battle rules, search, or UI.

## Verification

- Local Node 24.15.0 on Windows. `npm test` passed all 66 tests after the
  test process could connect to its temporary MongoDB over loopback. The
  restricted first run produced `EACCES` for those connections.
- `npm run typecheck`, `npm run lint`, and `npm run format:check` passed.
- Before the baseline changes, Codex Cloud setup passed the production build
  and all 60 existing unit and integration tests. Its first browser run passed
  24 of 25 tests, then the worker timing test passed on an isolated rerun.
  The browser suite was not rerun locally for these test-only changes.
