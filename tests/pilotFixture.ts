import { KINGS, boardFixture, unitAt } from "./fixtures";
import { newCourt, computerDecision } from "@/lib/battle/court";
import { submitMove } from "@/lib/game";

// Find a normal dice stream with two knockouts. No draw injection.
export function pilotFixture() {
  for (let seed = 1; seed <= 1000; seed++) {
    const s = boardFixture(
      [...KINGS, ["P", [1, 0]], ["r", [0, 1]], ["n", [2, 7]]],
      "white",
      seed,
    );
    s.court = newCourt(s);
    s.court.black.crown = "done";
    unitAt(s, [0, 1]).hp = 1;
    unitAt(s, [0, 4]).hp = 1;
    unitAt(s, [2, 7]).hp = 1;
    s.court.deeds[s.pieceIds[2][7]!].defeated.push("P");
    const next = submitMove(s, {
      side: "white",
      revision: 0,
      from: [1, 0],
      to: [0, 1],
      promotion: "q",
    }).state;
    if (next.board[0][1] !== "Q" || !next.court?.pending) continue;
    const choice = submitMove(next, computerDecision(next)).state;
    const reply = submitMove(choice, {
      side: "black",
      revision: 2,
      from: [0, 4],
      to: [0, 5],
    }).state;
    if (
      submitMove(reply, {
        side: "white",
        revision: 3,
        from: [0, 1],
        to: [0, 5],
      }).state.terminal?.winner === "white"
    )
      return s;
  }
  throw Error("No stream found");
}
