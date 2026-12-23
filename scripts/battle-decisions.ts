// Run with npx tsx scripts/battle-decisions.ts. Exclude worker startup,
// rendering and the post-battle pause from the decision measurements.
import { DIFFICULTY } from "../lib/ai/difficulty";
import { unitGrid } from "../lib/battle/resolve";
import { searchBattle } from "../lib/battle/search";
import { type Square, squareName } from "../lib/chess";
import { boardFixture, unitAt } from "../tests/fixtures";

for (const [file, previous] of [
  [0, ""],
  [1, ""],
  [2, ""],
  [0, "b8 → a8"],
  [1, "a8 → b8"],
] as const) {
  const king: Square = [0, file];
  const s = boardFixture(
    [
      ["K", [3, 4]],
      ["Q", [1, 2]],
      ["k", king],
    ],
    "black",
  );
  unitAt(s, [3, 4]).hp = 2;
  unitAt(s, king).hp = file === 2 ? 15 : 3;
  const input = {
    ...DIFFICULTY.normal,
    board: s.board,
    side: s.sideToMove,
    rights: s.rights,
    units: unitGrid(s),
    positions: s.positions,
    rules: "battle" as const,
    recentRoutes: previous ? [previous] : [],
  };
  searchBattle(input);
  const results = Array.from({ length: 40 }, () => searchBattle(input));
  const times = results.map((r) => r.elapsedMs).sort((a, b) => a - b);
  console.log(squareName(king), previous || "fresh", {
    choices: [...new Set(results.map((r) => squareName(r.moves[0].to)))],
    depths: [...new Set(results.map((r) => r.completedDepth))],
    medianMs: times[19],
    p95Ms: times[37],
  });
}
