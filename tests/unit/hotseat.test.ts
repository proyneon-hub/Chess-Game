import { expect, it } from "vitest";
import { createCourtGame, submitMove, replayCourt } from "@/lib/game";
import { computerDecision } from "@/lib/battle/court";
import { recordTurn, undoTurn } from "@/lib/game/undo";
import { unitAt } from "../fixtures";
import { loadState } from "@/lib/game/validation";

it("hot seat alternates owners, undo restores Black’s choice and replay follows the replacement turn", () => {
  const start = createCourtGame(4);
  start.battle.count = 1;
  for (const [side, row] of [
    ["black", 0],
    ["white", 7],
  ] as const) {
    start.court![side].actions = 4;
    unitAt(start, [row, 1]).hp = 1;
    start.court!.deeds[start.pieceIds[row][1]!].defeated.push("p");
  }
  const first = submitMove(start, {
    side: "white",
    revision: 0,
    from: [6, 4],
    to: [4, 4],
  });
  const h = recordTurn({ start, completed: [] }, first);
  const black = loadState(first.state);
  const move = {
    side: "black" as const,
    revision: 1,
    from: [1, 4] as [number, number],
    to: [3, 4] as [number, number],
  };
  const choice = computerDecision(black);
  expect(submitMove(black, move).requestAccepted).toBe(false);
  expect(submitMove(black, { ...choice, side: "white" }).requestAccepted).toBe(
    false,
  );
  const resolved = submitMove(black, choice);
  expect(resolved.turnConsumed).toBe(false);
  expect(recordTurn(h, resolved)).toBe(h);
  expect(submitMove(resolved.state, choice).requestAccepted).toBe(false);
  const second = submitMove(resolved.state, { ...move, revision: 2 });
  expect(second.state.court?.pending?.id).toMatch(/^white/);
  const white = submitMove(second.state, computerDecision(second.state));
  expect(white.state.court!.white.rest).toBeTruthy();
  const restored = undoTurn(recordTurn(h, second), white.state);
  expect(restored.game).toEqual({ ...black, revision: 5 });
  expect(submitMove(restored.game, choice).requestAccepted).toBe(false);
  const again = submitMove(restored.game, computerDecision(restored.game));
  const end = submitMove(again.state, { ...move, revision: 6 });
  expect(end.requestAccepted).toBe(true);
  expect(replayCourt(start, end.state.court!.journal)).toEqual(end.state);
});
