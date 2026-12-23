import { appendFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createGameState, submitMove, type GameState } from "../lib/game";
import { searchBattle } from "../lib/battle/search";
import { unitGrid } from "../lib/battle/resolve";
import { computerDecision, newCourt } from "../lib/battle/court";
import { seedRng, draw } from "../lib/game/rng";
import { start } from "./studyPositions";
import type { Side } from "../lib/chess";
const old: {
  searchBattle: typeof searchBattle;
  submitMove: typeof submitMove;
  createGameState: typeof createGameState;
} = createRequire(process.cwd() + "/package.json")(process.env.OLD!);
function play(name: string, seed: number, mode: string, swap: boolean) {
  let s: GameState = start(name, seed);
  if (mode === "baseline" && name === "opening") s = old.createGameState(seed);
  if (mode === "court") s.court = newCourt(s);
  const rng = [seedRng(seed * 13 + 5), seedRng(seed * 13 + 6)];
  const routes = new Set<string>(),
    trace: unknown[] = [];
  let repeats = 0,
    kings = 0,
    promotions = 0,
    offers = 0;
  while (s.status === "active" && s.ply < 120) {
    const side: Side = s.sideToMove;
    if (s.court?.pending) {
      offers++;
      const a = computerDecision(s),
        r = submitMove(s, a);
      if (!r.requestAccepted || r.turnConsumed || r.state.court?.pending)
        throw Error(r.message);
      trace.push([side, a.encounter, a.choice]);
      s = r.state;
    }
    const legacy =
      mode === "baseline" ||
      (mode === "duel" && side === (swap ? "white" : "black"));
    const ai = rng[Number((side === "black") !== swap)];
    const input = {
      rules: "battle" as const,
      board: s.board,
      side,
      rights: s.rights,
      positions: s.positions,
      units: unitGrid(s),
      depth: 3,
      maxNodes: 255,
      budgetMs: Infinity,
      spreadCp: 15,
      recentRoutes: s.moves
        .slice(-12)
        .flatMap(
          ({ text }) =>
            text
              .match(new RegExp(side + " king ([a-h][1-8] → [a-h][1-8])", "i"))
              ?.slice(1) ?? [],
        ),
    };
    const t = performance.now();
    const result = (legacy ? old.searchBattle : searchBattle)(input, () =>
      draw(ai),
    );
    const us = Math.round((performance.now() - t) * 1000);
    const m = result.moves[0],
      [i, j] = m.from,
      [x, y] = m.to,
      id = s.pieceIds[i][j]!;
    const r = (mode === "baseline" ? old.submitMove : submitMove)(s, {
      ...m,
      revision: s.revision,
    });
    if (!r.requestAccepted || !r.turnConsumed) throw Error(r.message);
    const next: GameState = r.state;
    const b = next.battle.last?.ply === next.ply ? next.battle.last : null;
    if (b?.defender.toLowerCase() === "k") kings++;
    const promoted =
      s.board[i][j]?.toLowerCase() === "p" &&
      (x === 0 || x === 7) &&
      next.pieceIds[x][y] === id;
    if (promoted) promotions++;
    const route = id + ":" + [i, j, x, y].join("");
    if (
      b ||
      promoted ||
      Object.entries(s.battle.units).some(
        ([key, u]) => next.battle.units[key]?.hp !== u.hp,
      )
    )
      routes.clear();
    else {
      if (routes.has(route)) repeats++;
      routes.add(route);
    }
    trace.push([
      side,
      [i, j, x, y].join("") + (m.promotion ?? ""),
      b ? [b.attackRoll, b.defenceRoll] : null,
      legacy ? 0 : 1,
      result.nodes,
      result.completedDepth,
      us,
    ]);
    s = next;
  }
  return {
    name,
    seed,
    mode,
    swap,
    plies: s.ply,
    winner: s.terminal?.winner ?? (s.terminal ? "draw" : "cap"),
    reason: s.terminal?.reason ?? "cap",
    repeats,
    kings,
    promotions,
    offers,
    pending: !!s.court?.pending,
    trace,
  };
}
const [file, first, last] = process.argv.slice(2);
if (
  !file ||
  !Number.isSafeInteger(Number(first)) ||
  !Number.isSafeInteger(Number(last)) ||
  Number(last) < Number(first)
)
  throw Error("Expected output.jsonl firstSeed lastSeed");

for (let seed = Number(first); seed <= Number(last); seed++)
  for (const name of [
    "corner",
    "escape",
    "queens",
    "exposed",
    "race",
    "opening",
  ])
    for (const swap of [false, true])
      for (const mode of ["baseline", "duel", "standard", "court"])
        appendFileSync(
          file,
          JSON.stringify(play(name, seed, mode, swap)) + "\n",
        );
