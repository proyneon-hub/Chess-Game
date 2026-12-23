import { expect, it, vi } from "vitest";
import { type Square, sameSquare, squareName } from "@/lib/chess";
import { movesFor, submitMove } from "@/lib/game";
import { publicState } from "@/lib/game/publicState";
import { loadState, validateState } from "@/lib/game/validation";
import { DIFFICULTY } from "@/lib/ai/difficulty";
import { unitGrid } from "@/lib/battle/resolve";
import { searchBattle } from "@/lib/battle/search";
import { odds } from "@/lib/battle/stats";
import { boardFixture, rolls, unitAt } from "../fixtures";

const a8: Square = [0, 0];
const b8: Square = [0, 1];
const c7: Square = [1, 2];
const e5: Square = [3, 4];
const d5: Square = [3, 3];

function cornerPosition(king: Square = b8, side: "white" | "black" = "white") {
  const state = boardFixture(
    [
      ["K", e5],
      ["Q", c7],
      ["k", king],
    ],
    side,
  );
  unitAt(state, e5).hp = 2;
  unitAt(state, king).hp = 15;
  return state;
}

it("replays the four queen attacks and ends the game exactly once", () => {
  let state = cornerPosition();
  const draw = vi.fn(rolls(6, 6, 6, 5, 6, 4, 5, 4));
  const queenId = state.pieceIds[1][2]!;
  const blackKingId = state.pieceIds[0][1]!;
  const steps = [
    { attackRoll: 6, defenceRoll: 6, damage: 3, hp: 12, king: [e5, d5] },
    { attackRoll: 6, defenceRoll: 5, damage: 4, hp: 8, king: [d5, e5] },
    { attackRoll: 6, defenceRoll: 4, damage: 5, hp: 3, king: [e5, d5] },
    { attackRoll: 5, defenceRoll: 4, damage: 4, hp: 0, king: null },
  ];

  for (const [index, step] of steps.entries()) {
    const attack = submitMove(
      state,
      { from: c7, to: b8, side: "white" },
      { draw },
    );
    state = attack.state;
    expect(attack.requestAccepted).toBe(true);
    expect(state.battle.last).toMatchObject({
      attackRoll: step.attackRoll,
      defenceRoll: step.defenceRoll,
      attackTotal: step.attackRoll + 7,
      defenceTotal: step.defenceRoll + 4,
      damage: step.damage,
      defenderHp: step.hp,
      outcome: step.king ? "wounded" : "defeated",
    });
    expect(publicState(state).battle?.defenderHp).toBe(step.hp);

    if (step.king) {
      expect(state.status).toBe("active");
      expect(state.pieceIds[1][2]).toBe(queenId);
      expect(state.pieceIds[0][1]).toBe(blackKingId);
      const [from, to] = step.king;
      for (const action of [
        { from: b8, to: a8, side: "black" },
        { from, to, side: "white" },
        { from: a8, to: b8, side: "black" },
      ] as const) {
        const move = submitMove(state, action, { draw });
        expect(move.requestAccepted).toBe(true);
        state = move.state;
      }
    }
    expect(draw).toHaveBeenCalledTimes((index + 1) * 2);
  }

  expect(state.terminal).toEqual({
    reason: "king-defeated",
    winner: "white",
    terminalPly: 13,
  });
  expect(state.board[1][2]).toBeNull();
  expect(state.board[0][1]).toBe("Q");
  expect(state.pieceIds[0][1]).toBe(queenId);
  expect(state.battle.units[blackKingId]).toBeUndefined();
  expect(
    state.events.filter((event) => event.message === state.result),
  ).toHaveLength(1);
  expect(() => validateState(structuredClone(state))).not.toThrow();
  const lateReply = submitMove(
    state,
    { from: b8, to: a8, side: "black" },
    { draw },
  );
  expect(lateReply.requestAccepted).toBe(false);
  expect(lateReply.state).toBe(state);
  expect(draw).toHaveBeenCalledTimes(8);
});

it("deals three damage when the rook beats the king by one", () => {
  const rook: Square = [7, 3];
  const king: Square = [7, 4];
  const state = boardFixture([
    ["K", e5],
    ["R", rook],
    ["k", king],
  ]);
  const attack = submitMove(
    state,
    { from: rook, to: king, side: "white" },
    { draw: rolls(4, 5) },
  );
  expect(attack.state.battle.last).toMatchObject({
    attackTotal: 10,
    defenceTotal: 9,
    damage: 3,
    defenderHp: 13,
    outcome: "wounded",
  });
  expect(unitAt(attack.state, king).hp).toBe(13);
});

it("repels the recorded pawn attack when the totals tie at eight", () => {
  const f6: Square = [2, 5];
  const state = boardFixture([
    ["K", [7, 4]],
    ["k", b8],
    ["P", e5],
    ["n", f6],
  ]);
  const { state: after } = submitMove(
    state,
    { from: e5, to: f6, side: "white" },
    { draw: rolls(5, 6) },
  );
  expect(after.battle.last).toMatchObject({
    attackTotal: 8,
    defenceTotal: 8,
    outcome: "repelled",
    damage: 0,
    attackerHp: 2,
    defenderHp: 5,
  });
  expect(after.board[3][4]).toBe("P");
  expect(after.board[2][5]).toBe("n");
  expect(after.sideToMove).toBe("black");
});

it("agrees with the public odds for all 36 queen attacks on a 3 HP king", () => {
  const state = cornerPosition();
  unitAt(state, b8).hp = 3;
  const view = publicState(state);
  const preview = odds(
    view.units[c7[0]][c7[1]]!,
    view.units[b8[0]][b8[1]]!,
    view.dice,
  );
  const counts = { defeated: 0, wounded: 0, repelled: 0, fell: 0 };
  for (let attack = 1; attack <= 6; attack++) {
    for (let defence = 1; defence <= 6; defence++) {
      const { state: result } = submitMove(
        state,
        { from: c7, to: b8, side: "white" },
        { draw: rolls(attack, defence) },
      );
      const resolved = publicState(result);
      expect(resolved.moves.at(-1)?.combat).toEqual({
        ...resolved.battle,
        attackerBefore: view.units[c7[0]][c7[1]]!.hp,
        defenderBefore: 3,
      });
      counts[result.battle.last!.outcome]++;
    }
  }
  expect(counts).toEqual({ defeated: 30, wounded: 0, repelled: 6, fell: 0 });
  expect([preview.defeat, preview.wound, preview.repel, preview.fall]).toEqual([
    counts.defeated / 36,
    counts.wounded / 36,
    counts.repelled / 36,
    counts.fell / 36,
  ]);
  expect(unitAt(state, b8).hp).toBe(3);
  expect(state.events).toHaveLength(0);
});

it("lets the cornered king move, with all three destinations in attack range", () => {
  const state = cornerPosition(a8, "black");
  const replies = movesFor(state);
  expect(replies.map(({ to }) => squareName(to)).sort()).toEqual([
    "a7",
    "b7",
    "b8",
  ]);
  for (const reply of replies) {
    const after = submitMove(state, reply).state;
    expect(
      movesFor(after).some(
        ({ from, to }) => sameSquare(from, c7) && sameSquare(to, reply.to),
      ),
    ).toBe(true);
  }
});

it("lets Normal choose the only unexposed retreat on the preceding turn", () => {
  const before = cornerPosition();
  unitAt(before, b8).hp = 6;
  const { state } = submitMove(
    before,
    { from: c7, to: b8, side: "white" },
    { draw: rolls(6, 6) },
  );
  const baseline = structuredClone(state);
  const search = searchBattle({
    rules: "battle",
    board: state.board,
    rights: state.rights,
    side: state.sideToMove,
    units: unitGrid(state),
    positions: state.positions,
    ...DIFFICULTY.normal,
  });
  expect(search.moves[0]).toEqual({ from: b8, to: a8, side: "black" });
  expect(state).toEqual(baseline);
});

it("keeps pre-hit HP on overkill, allowlists history and reads legacy moves", () => {
  const start = cornerPosition();
  unitAt(start, b8).hp = 1;
  const { state } = submitMove(
    start,
    { from: c7, to: b8, side: "white" },
    { draw: rolls(6, 1) },
  );
  const m = state.moves.at(-1)!;
  Object.assign(m.combat!, { privateNote: "hidden" });
  const view = publicState(loadState(state));
  expect(view.moves.at(-1)?.combat).toMatchObject({
    defenderBefore: 1,
    defenderHp: 0,
  });
  expect(view.moves.at(-1)?.combat).not.toHaveProperty("privateNote");
  m.combat!.defenderBefore = -1;
  expect(() => loadState(state)).toThrow();
  delete m.combat;
  const legacy = publicState(loadState(state));
  expect(legacy.battle).toEqual(view.battle);
  expect(legacy.moves.at(-1)?.combat).toBeUndefined();
});
