// Replay archived moves against the current reducer with its own seeded dice.
// The baseline traces also act as cross-revision gameplay checks.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { start } from "./studyPositions";
import { submitMove, replayCourt } from "../lib/game";
import type { Action, Side } from "../lib/game/types";
import { computerDecision, newCourt } from "../lib/battle/court";
import { validateState } from "../lib/game/validation";
import type { PromotionKind } from "../lib/chess";
const [file, filter] = process.argv.slice(2);
const raw = readFileSync(file);
let count = 0,
  plies = 0,
  choices = 0;
const lines = (file.endsWith(".gz") ? gunzipSync(raw) : raw)
  .toString()
  .trim()
  .split("\n");
for (const line of lines) {
  const g = JSON.parse(line);
  if (filter && filter !== [g.name, g.seed, g.mode, Number(g.swap)].join("/"))
    continue;
  const initial = start(g.name, g.seed);
  if (g.mode === "court") initial.court = newCourt(initial);
  let s = initial;
  let decisions = 0,
    attacks = 0,
    promotions = 0;
  for (const step of g.trace) {
    const [side, code, payload] = step as [
      Side,
      string,
      string | number[] | null,
    ];
    let action: Action;
    if (step.length === 3) {
      assert(s.court?.pending);
      action = computerDecision(s);
      assert.equal(action.encounter, code);
      assert.equal(action.choice, payload);
      decisions++;
    } else {
      assert(!s.court?.pending);
      const [i, j, x, y] = code.slice(0, 4).split("").map(Number);
      action = {
        from: [i, j],
        to: [x, y],
        side,
        revision: s.revision,
        ...(code[4] ? { promotion: code[4] as PromotionKind } : {}),
      };
    }
    assert.equal(s.sideToMove, side);
    const result = submitMove(s, action);
    assert(result.requestAccepted, result.message);
    const next = result.state;
    if ("from" in action) {
      const b = next.battle.last?.ply === next.ply ? next.battle.last : null;
      assert.deepEqual(b ? [b.attackRoll, b.defenceRoll] : null, payload);
      if (b?.defender.toLowerCase() === "k") attacks++;
      if (
        action.promotion &&
        next.board[action.to[0]][action.to[1]]?.toLowerCase() ===
          action.promotion &&
        result.state.pieceIds[action.to[0]][action.to[1]] ===
          s.pieceIds[action.from[0]][action.from[1]]
      )
        promotions++;
    }
    s = next;
    if (filter) console.log(s.ply, s.lastAction?.message);
  }
  validateState(s);
  if (s.court) assert.deepEqual(replayCourt(initial, s.court.journal), s);
  assert.equal(s.ply, g.plies);
  assert.equal(attacks, g.kings);
  assert.equal(promotions, g.promotions);
  assert.equal(decisions, g.offers);
  assert.equal(s.terminal?.reason ?? "cap", g.reason);
  assert.equal(s.terminal?.winner ?? (s.terminal ? "draw" : "cap"), g.winner);
  assert.equal(!!s.court?.pending, g.pending);
  count++;
  plies += s.ply;
  choices += decisions;
}
assert(count);
console.log({ count, plies, choices });
