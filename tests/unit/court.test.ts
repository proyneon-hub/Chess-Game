import { expect, test } from "vitest";
import { council } from "../courtFixture";
import { KINGS, boardFixture, unitAt, rolls } from "../fixtures";
import {
  createCourtGame,
  createGameState,
  replayCourt,
  submitMove,
  type GameState,
} from "@/lib/game";
import {
  computerDecision,
  eligibleKind,
  decision,
  newCourt,
  options,
} from "@/lib/battle/court";
import { loadState } from "@/lib/game/validation";
import { undoTurn, recordTurn } from "@/lib/game/undo";
import type { Square } from "@/lib/chess";
import { unitGrid } from "@/lib/battle/resolve";
import { outcomes } from "@/lib/battle/search";
import { odds, strike } from "@/lib/battle/stats";
const choose = (s: GameState, key: string) =>
  submitMove(
    s,
    decision(
      s,
      options(s).find((o) => o.key === key)!,
    ),
  ).state;
function move(s: GameState, from: Square, to: Square, ...dice: number[]) {
  const result = submitMove(
    s,
    { from, to, revision: s.revision, side: s.sideToMove },
    dice.length ? { draw: rolls(...dice) } : {},
  );
  expect(result.turnConsumed).toBe(true);
  return result.state;
}
test("court reload, validation, stale choice, deterministic decision and undo", () => {
  const s = loadState(JSON.parse(JSON.stringify(council())));
  const a = computerDecision(s);
  expect(computerDecision(s)).toEqual(a);
  for (const bad of [
    { ...a, choice: "leave/bogus" },
    { ...a, encounter: "stale" },
    { ...a, revision: 0 },
    { ...a, side: "black" as const },
    {
      side: "white" as const,
      revision: 1,
      from: [4, 2] as Square,
      to: [2, 3] as Square,
    },
  ]) {
    expect(submitMove(s, bad).state).toBe(s);
  }
  const r = submitMove(s, a);
  expect(r.turnConsumed).toBe(false);
  expect(r.state.battle).toEqual(s.battle);
  expect(submitMove(r.state, a).requestAccepted).toBe(false);
  const h = recordTurn({ start: s, completed: [] }, r);
  const next = submitMove(r.state, {
    side: "white",
    revision: r.state.revision,
    from: [7, 4],
    to: [7, 5],
  });
  const back = undoTurn(recordTurn(h, next), next.state).game;
  expect(back.court).toEqual(s.court);
  expect(submitMove(back, a).requestAccepted).toBe(false);
  expect(choose(back, "ready").court!.white.rest).toBeNull();
  expect(() =>
    loadState({ ...s, court: { ...s.court, version: 2 } }),
  ).toThrow();
});
test("attacked knight rests, breaks leave only when moved, or dies without penalty", () => {
  const s = choose(council(), "leave");
  const first = move(s, [7, 4], [7, 5]);
  const safe = move(first, [0, 2], [4, 2], 1, 6);
  expect(safe.court!.white.rest?.left).toBe(1);
  const honored = move(safe, [7, 5], [7, 4]);
  expect(honored.court!.white.trust).toBe(1);
  expect(unitAt(honored, [4, 2]).hp).toBe(2);
  expect(honored.court!.deeds[s.pieceIds[4][2]!].honored).toBe(1);
  const broken = move(s, [4, 2], [2, 3]);
  expect(broken.court!.white.trust).toBe(-1);
  expect(broken.court!.white.rest).toBeNull();
  const death = move(first, [0, 2], [4, 2], 6, 1);
  expect(death.court!.white).toMatchObject({ trust: 0, rest: null });
  expect(death.events.at(-1)?.message).toMatch(/without penalty/);
});
test("guard expires, changes damage after minimum and agrees with all 36 preview and simulation outcomes", () => {
  const start = council("protection"),
    s = move(choose(start, "guard"), [7, 4], [7, 5]);
  const units = unitGrid(s),
    a = units[0][2]!,
    d = units[4][2]!;
  const rng = structuredClone(s.battle.rngState);
  const simulated = outcomes(
    { ...s, units },
    { from: [0, 2], to: [4, 2], side: "black" },
  );
  expect(simulated.every(({ node }) => !node.units[4][2]?.guarded)).toBe(true);
  const o = odds(a, d);
  expect(o.minDamage).toBe(2);
  let kills = 0;
  for (let i = 1; i <= 6; i++)
    for (let j = 1; j <= 6; j++) {
      const end = move(s, [0, 2], [4, 2], i, j);
      expect(end.battle.last).toMatchObject(strike(a, d, i, j));
      if (!end.battle.last!.defenderHp) kills++;
      expect(end.court!.white.guard).toBe("");
    }
  expect(kills / 36).toBe(o.defeat);
  expect(s.battle.rngState).toEqual(rng);
  const expired = move(s, [0, 5], [0, 4]);
  expect(expired.events.at(-1)?.message).toMatch(/expired unused/);
  expect(replayCourt(start, expired.court!.journal.slice(1))).toEqual(expired);
});
test("volunteer requires earlier protection and trust, spent once", () => {
  const s = council("crown");
  expect(options(s)[0].disabled).toBe(true);
  s.court!.white.trust = 1;
  expect(options(s)[0].disabled).toBe(true);
  s.court!.deeds[s.pieceIds[4][2]!].supported = 0;
  expect(options(s)[0].detail).toContain("c4");
  const next = move(choose(s, "volunteer"), [7, 4], [7, 5]);
  expect(next.court!.white.trust).toBe(0);
  expect(unitGrid(next)[7][5]!.defence).toBe(5);
  expect(unitGrid(move(next, [0, 5], [0, 4]))[7][5]!.defence).toBe(4);
});
test("march cancels for free or charges once after combat, deterministic dice replay", () => {
  const s = council("crown");
  const a = decision(
    s,
    options(s).find((o) => o.key === "march" && o.detail.includes("a3"))!,
  );
  const march = submitMove(s, a).state;
  expect(unitGrid(march)[5][0]!.attack).toBe(7);
  expect(move(march, [7, 4], [7, 5]).court!.white.trust).toBe(0);
  const end = move(march, [5, 0], [3, 0], 6, 1);
  expect(unitAt(end, [3, 0]).hp).toBe(4);
  expect(end.court!.white.trust).toBe(-1);
  expect(end.court!.journal.at(-1)?.dice).toEqual([6, 1]);
  expect(replayCourt(s, end.court!.journal.slice(1))).toEqual(end);
});
test("promotion is explicit and preserves deeds, victory preempts progression", () => {
  const s = boardFixture([...KINGS, ["P", [1, 0]], ["r", [0, 1]]]);
  s.court = newCourt(s);
  const id = s.pieceIds[1][0]!;
  unitAt(s, [0, 1]).hp = 5;
  s.court.deeds[id].survived = 4;
  const a = {
    from: [1, 0] as Square,
    to: [0, 1] as Square,
    side: "white" as const,
    revision: 0,
  };
  expect(submitMove(s, a).requestAccepted).toBe(false);
  const next = submitMove(
    s,
    { ...a, promotion: "q" },
    { draw: rolls(6, 1) },
  ).state;
  expect(next.pieceIds[0][1]).toBe(id);
  expect(next.court!.deeds[id].titles).toContain("Rookbreaker");
  expect(unitAt(next, [0, 1]).maxHp).toBe(9);
  expect(next.court!.deeds[id]).toMatchObject({ survived: 5, former: "P" });
  const win = boardFixture([...KINGS, ["R", [1, 4]]]);
  win.court = newCourt(win);
  unitAt(win, [0, 4]).hp = 1;
  const end = move(win, [1, 4], [0, 4], 6, 1);
  expect(end.terminal?.winner).toBe("white");
  expect(end.court?.pending).toBeUndefined();
  expect(end.events.at(-1)?.message).toEqual(end.result);
});
test("standard save and pilot normal seeded play", () => {
  expect(loadState(createGameState(1)).court).toBeUndefined();
  const s = createCourtGame(42);
  const end = move(
    move(move(s, [6, 4], [4, 4]), [1, 3], [3, 3]),
    [4, 4],
    [3, 3],
  );
  expect(replayCourt(s, end.court!.journal)).toEqual(end);
});
test("opening once, middle cooldown, late precedence and reserved fifth", () => {
  const s = createCourtGame(1),
    c = s.court!.white;
  unitAt(s, [7, 1]).hp = 1;
  s.court!.deeds[s.pieceIds[7][1]!].defeated.push("p");
  c.actions = 4;
  expect(eligibleKind(s)).toBeUndefined();
  s.battle.count = 1;
  c.actions = 3;
  expect(eligibleKind(s)).toBeUndefined();
  c.actions = 4;
  expect(eligibleKind(s)).toBe("knight");
  c.choices = 1;
  c.last = 4;
  c.actions = 10;
  expect(eligibleKind(s)).toBeUndefined();
  c.actions = 11;
  c.last = 8;
  expect(eligibleKind(s)).toBeUndefined();
  c.actions++;
  expect(eligibleKind(s)).toBe("knight");
  c.actions = 26;
  c.last = 22;
  expect(eligibleKind(s)).toBeUndefined();
  c.actions++;
  expect(eligibleKind(s)).toBe("knight");
  c.choices = 4;
  expect(eligibleKind(s)).toBeUndefined();
  const late = council();
  Object.assign(late.court!.white, { last: 7, choices: 1 });
  expect(eligibleKind(late)).toBeUndefined();
  Object.assign(late.court!.white, { last: 6, choices: 3 });
  const leave = choose(late, "leave");
  expect(eligibleKind(leave)).toBeUndefined();
  expect(move(leave, [4, 2], [2, 3]).court!.white.choices).toBe(5);
});
test("actual guard support unlocks volunteers after five actions, with trust capped", () => {
  let s = council("protection");
  s.court!.white.trust = 1;
  s = choose(s, "guard");
  unitAt(s, [7, 4]).hp = 4;
  for (let i = 0; i < 5; i++) {
    s = move(s, [7, i % 2 ? 5 : 4], [7, i % 2 ? 4 : 5]);
    s = move(s, [0, i % 2 ? 4 : 5], [0, i % 2 ? 5 : 4]);
    if (i < 4) expect(s.court!.pending).toBeUndefined();
  }
  expect(s.court!.pending?.kind).toBe("crown");
  expect(options(s)[0]).toMatchObject({
    disabled: false,
    target: s.pieceIds[4][2],
  });
  expect(choose(s, "volunteer").court!.white.trust).toBe(0);
  const low = council();
  low.court!.white.trust = -2;
  expect(move(choose(low, "leave"), [4, 2], [2, 3]).court!.white.trust).toBe(
    -2,
  );
});
test("black decisions depend on available moves and visible history only", () => {
  const s = createCourtGame(4);
  s.court!.black.actions = 4;
  s.battle.count = 1;
  unitAt(s, [0, 1]).hp = 1;
  s.court!.deeds[s.pieceIds[0][1]!].defeated.push("P");
  const next = move(s, [6, 4], [4, 4]);
  const a = computerDecision(next);
  next.battle.rngState.gameplay = 5;
  expect(computerDecision(next)).toEqual(a);
  expect(submitMove(next, a).state.court!.black.rest?.left).toBe(2);
});
