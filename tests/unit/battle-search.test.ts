import { expect, it, vi } from "vitest";
import { type Square } from "@/lib/chess";
import { positionKey } from "@/lib/chessRules";
import { DIFFICULTY } from "@/lib/ai/difficulty";
import { allBattleMoves } from "@/lib/battle/moves";
import { unitGrid } from "@/lib/battle/resolve";
import { outcomes, searchBattle } from "@/lib/battle/search";
import { movesFor, submitMove } from "@/lib/game";
import { boardFixture, KINGS, rolls, unitAt } from "../fixtures";

const inputFor = (s: ReturnType<typeof boardFixture>) => ({
  board: s.board,
  units: unitGrid(s),
  side: s.sideToMove,
  rights: s.rights,
  positions: s.positions,
  ...DIFFICULTY.normal,
  budgetMs: 10000,
});
const a8: Square = [0, 0],
  b8: Square = [0, 1],
  c7: Square = [1, 2];
function corner(king: Square, hp: number) {
  const s = boardFixture(
    [
      ["K", [3, 4]],
      ["Q", c7],
      ["k", king],
    ],
    "black",
  );
  unitAt(s, [3, 4]).hp = 2;
  unitAt(s, king).hp = hp;
  return s;
}

it("uses all 36 independent rolls and merges only identical successor states", () => {
  const s = corner(b8, 12);
  const move = { from: b8, to: c7, side: "black" as const };
  const branches = outcomes(inputFor(s), move);
  const counts = branches.map(() => 0);
  for (let a = 1; a <= 6; a++)
    for (let d = 1; d <= 6; d++) {
      const { state } = submitMove(s, move, { draw: rolls(a, d) });
      const expected = {
        board: state.board,
        rights: state.rights,
        units: unitGrid(state),
      };
      const index = branches.findIndex(
        ({ node }) =>
          JSON.stringify([node.board, node.rights, node.units]) ===
          JSON.stringify([expected.board, expected.rights, expected.units]),
      );
      expect(index).toBeGreaterThanOrEqual(0);
      counts[index]++;
    }
  expect(branches.length).toBeGreaterThan(3);
  expect(branches.map((b) => b.p)).toEqual(counts.map((c) => c / 36));
});

it("keeps every legal action including quiet and contested underpromotions", () => {
  const s = boardFixture([...KINGS, ["P", [1, 1]], ["r", a8]]);
  const { moves } = searchBattle({ ...inputFor(s), depth: 2 });
  expect(moves).toHaveLength(movesFor(s).length + 6);
  for (const to of [a8, b8]) {
    expect(
      moves
        .filter((m) => m.to[0] === 0 && m.to[1] === to[1])
        .map((m) => m.promotion)
        .sort(),
    ).toEqual(["b", "n", "q", "r"]);
  }
  for (const m of moves) expect(submitMove(s, m).requestAccepted).toBe(true);
});

it("changes an equally exposed king route without drawing randomness or changing state", () => {
  const s = corner(a8, 3);
  const input = { ...inputFor(s), recentRoutes: ["b8 → a8"] };
  const snapshot = structuredClone({ s, input });
  const random = vi.fn(() => 0);
  const result = searchBattle(input, random);
  expect(result.completedDepth).toBe(3);
  expect(result.moves[0].to).toEqual([1, 0]);
  expect(searchBattle(input, random).moves).toEqual(result.moves);
  expect(random).not.toHaveBeenCalled();
  expect({ s, input }).toEqual(snapshot);
});

it.each([3, 8, 12])(
  "takes the safe retreat even if it reverses a route at %i HP",
  (hp) => {
    const s = corner(b8, hp);
    expect(
      searchBattle({ ...inputFor(s), recentRoutes: ["a8 → b8"] }).moves[0].to,
    ).toEqual(a8);
  },
);

it("discards an interrupted iteration and finishes the first action even at a zero deadline", () => {
  const s = corner(b8, 3),
    input = inputFor(s);
  const complete = searchBattle({ ...input, depth: 2 });
  const bounded = searchBattle({ ...input, maxNodes: complete.nodes + 2 });
  expect(bounded.completedDepth).toBe(2);
  expect(bounded.nodes).toBe(complete.nodes + 2);
  expect(bounded.moves).toEqual(complete.moves);
  const expired = searchBattle({ ...input, budgetMs: 0 });
  expect(expired.completedDepth).toBe(0);
  expect(expired.nodes).toBe(outcomes(input, expired.moves[0]).length);
  expect(submitMove(s, expired.moves[0]).requestAccepted).toBe(true);
});

it("sets up a strike against every retreat with only two completed plies", () => {
  const s = boardFixture([
    ["K", [3, 3]],
    ["k", [7, 7]],
    ["Q", [3, 0]],
    ["R", [6, 0]],
  ]);
  unitAt(s, [7, 7]).hp = 2;
  const input = inputFor(s);
  const twoPly = searchBattle({ ...input, depth: 2 });
  const result = searchBattle({ ...input, maxNodes: twoPly.nodes + 2 });

  expect(result.completedDepth).toBe(2);
  expect(result.moves[0]).toEqual({
    from: [3, 0],
    to: [2, 1],
    side: "white",
  });
  const after = outcomes(input, result.moves[0])[0].node;
  const replies = allBattleMoves(after.board, "black", after.rights);
  expect(replies).toHaveLength(3);
  for (const reply of replies) {
    const next = outcomes(after, reply)[0].node;
    const kingAttacks = allBattleMoves(next.board, "white", next.rights).filter(
      ({ to: [r, c] }) => next.board[r][c] === "k",
    );
    const defeatOdds = kingAttacks.map((attack) =>
      outcomes(next, attack).reduce(
        (p, { node, p: weight }) =>
          p + (node.board.some((row) => row.includes("k")) ? 0 : weight),
        0,
      ),
    );
    expect(Math.max(...defeatOdds)).toBeGreaterThanOrEqual(26 / 36);
  }
});

it("recognizes a fivefold escape but never counts a wound on an unchanged board as a repeat", () => {
  const s = corner(a8, 3);
  const draw = movesFor(s).find((m) => m.to[0] === 1 && m.to[1] === 1)!;
  const after = submitMove(s, draw).state;
  s.positions[positionKey(after.board, "white", after.rights)] = 4;
  expect(
    searchBattle({ ...inputFor(s), depth: 2, recentRoutes: ["b7 → a8"] })
      .moves[0],
  ).toEqual(draw);

  const exposed = corner(b8, 3);
  const input = { ...inputFor(exposed), depth: 2 };
  const before = searchBattle(input);
  // A strike that leaves both units standing has the same geometry.
  exposed.positions[positionKey(exposed.board, "white", exposed.rights)] = 4;
  const result = searchBattle(input);
  expect(result.nodes).toBe(before.nodes);
  expect(result.moves).toEqual(before.moves);
});

it("matches en passant, castling and a home rook falling on a repel", () => {
  const s = boardFixture([
    ...KINGS,
    ["P", [3, 3]],
    ["p", [3, 4]],
    ["R", [7, 7]],
    ["b", [6, 7]],
  ]);
  s.rights.enPassant = [2, 4];
  s.rights.castling.white.king = true;
  unitAt(s, [7, 7]).hp = 1;
  for (const [from, to] of [
    [
      [3, 3],
      [2, 4],
    ],
    [
      [7, 4],
      [7, 6],
    ],
    [
      [7, 7],
      [6, 7],
    ],
  ] as [Square, Square][]) {
    const m = { from, to, side: "white" as const };
    const variants = outcomes(inputFor(s), m);
    for (const faces of [
      [1, 6],
      [6, 1],
    ]) {
      const result = submitMove(s, m, { draw: rolls(...faces) });
      expect(result.requestAccepted).toBe(true);
      const { state } = result;
      expect(variants.map((v) => v.node)).toContainEqual({
        board: state.board,
        units: unitGrid(state),
        rights: state.rights,
      });
    }
  }
});
