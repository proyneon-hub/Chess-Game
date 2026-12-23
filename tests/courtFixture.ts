import { boardFixture, KINGS, unitAt } from "./fixtures";
import { newCourt } from "@/lib/battle/court";
import { submitMove } from "@/lib/game";
export function council(kind: "knight" | "protection" | "crown" = "knight") {
  const s = boardFixture(
    [...KINGS, ["N", [4, 2]], ["R", [5, 0]], ["r", [0, 2]], ["p", [3, 0]]],
    "black",
  );
  const court = newCourt(s);
  s.court = court;
  s.battle.count = 1;
  court.white.actions = 11;
  unitAt(s, [4, 2]).hp = kind === "knight" ? 1 : 4;
  const d = court.deeds[s.pieceIds[4][2]!];
  d.defeated.push("p");
  d.survived++;
  unitAt(s, [5, 0]).hp = 5;
  if (kind === "crown") unitAt(s, [7, 4]).hp = 4;
  return submitMove(s, { side: "black", revision: 0, from: [0, 4], to: [0, 5] })
    .state;
}
