import { createGameState } from "../lib/game";
import { boardFixture, KINGS, unitAt } from "../tests/fixtures";
export function start(name: string, seed: number) {
  switch (name) {
    case "opening":
      return createGameState(seed);
    case "queens":
      return boardFixture(
        [...KINGS, ["Q", [4, 3]], ["q", [3, 3]], ["N", [5, 2]], ["n", [2, 5]]],
        "white",
        seed,
      );
    case "race":
      return boardFixture(
        [...KINGS, ["P", [1, 1]], ["p", [6, 6]]],
        "white",
        seed,
      );
    case "exposed":
      return boardFixture(
        [
          ["K", [4, 4]],
          ["k", [0, 4]],
          ["r", [4, 0]],
          ["B", [5, 3]],
          ["p", [3, 5]],
        ],
        "black",
        seed,
      );
    case "corner":
    case "escape": {
      const k = name === "corner" ? 0 : 1;
      const s = boardFixture(
        [
          ["K", [3, 4]],
          ["Q", [1, 2]],
          ["k", [0, k]],
        ],
        "black",
        seed,
      );
      unitAt(s, [3, 4]).hp = 2;
      unitAt(s, [0, k]).hp = k ? 8 : 3;
      return s;
    }
  }
  throw Error("Unknown position");
}
