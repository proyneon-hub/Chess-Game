import { test, expect, type APIRequestContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import mongoose from "mongoose";
import { pilotFixture } from "../pilotFixture";
import { replayCourt } from "@/lib/game";
import { publicState } from "@/lib/game/publicState";
import type { GameState } from "@/lib/game/types";

test("signed players commit a promotion, decision, reply and terminal attack exactly once", async ({
  playwright,
  baseURL,
}) => {
  const { uri } = JSON.parse(
    readFileSync(".test-services/mongodb.json", "utf8"),
  );
  expect(uri).toMatch(/^mongodb:\/\/127\.0\.0\.1:\d+\/chess_browser_test/);
  const db = await mongoose.createConnection(uri).asPromise();
  const client = () =>
    playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: { origin: baseURL! },
    });
  const w = await client(),
    b = await client(),
    guest = await client();
  try {
    const created = await (
      await w.post("/api/matches", { data: { court: 1 } })
    ).json();
    expect(created.state.court.version).toBe(1);
    const inviteId = created.id,
      path = "/api/matches/" + inviteId;
    const matches = db.collection("gamematches");
    const start = pilotFixture();
    await matches.updateOne(
      { inviteId },
      { $set: { state: start }, $inc: { version: 1 } },
    );
    const stored = async () =>
      (await matches.findOne({ inviteId }))!.state as GameState;
    expect((await b.post(path + "/join", { data: {} })).status()).toBe(409);
    expect(
      (await b.post(path + "/join", { data: { court: 1 } })).status(),
    ).toBe(200);
    async function sync(version: number) {
      const [white, black] = await Promise.all(
        [w, b].map(async (client) => (await client.get(path)).json()),
      );
      expect(white.playerSide).toBe("white");
      expect(black.playerSide).toBe("black");
      expect(white.version).toBe(version);
      expect(black.version).toBe(version);
      expect(white.state).toEqual(black.state);
      expect(JSON.stringify(white)).not.toMatch(
        /pieceIds|rngState|gameplay|journal|white_pawn_|black_knight_|receipts|PlayerId/,
      );
      const game = await stored();
      expect(white.state).toEqual(
        JSON.parse(JSON.stringify(publicState(game))),
      );
      expect(replayCourt(start, game.court!.journal)).toEqual(game);
      return white.state;
    }
    const action = (expectedVersion: number) => ({
      expectedVersion,
      actionId: randomUUID(),
    });
    const post = async (
      client: APIRequestContext,
      data: object,
      status: number,
    ) => {
      const res = await client.post(path, { data });
      expect(res.status(), await res.text()).toBe(status);
      return res.json();
    };
    await sync(3);
    const promote = { ...action(3), from: [1, 0], to: [0, 1], promotion: "q" };
    await post(w, { ...promote, dice: [6, 1] }, 400);
    await post(w, { ...promote, promotion: undefined }, 422);
    await post(w, promote, 200);
    const pending = await sync(4);
    expect(
      pending.court.white.pieces.find((p: { label: string }) =>
        p.label.includes("b8"),
      ).d,
    ).toMatchObject({
      former: "P",
      titles: expect.arrayContaining(["Rookbreaker"]),
    });
    expect((await stored()).pieceIds[0][1]).toBe(start.pieceIds[1][0]);
    const choice = {
      ...action(4),
      type: "court",
      encounter: pending.court.pending.id,
      option: 0,
    };
    await post(b, { ...action(4), from: [0, 4], to: [0, 5] }, 422);
    await post(w, choice, 422);
    await post(guest, choice, 403);
    await post(b, { ...choice, expectedVersion: 3 }, 409);
    await post(b, { ...choice, option: 55 }, 422);
    await post(b, { ...choice, encounter: "white/0/knight" }, 422);
    await post(b, { ...choice, side: "black" }, 400);
    await sync(4);
    const raced = await Promise.all([
      post(b, choice, 200),
      post(b, choice, 200),
    ]);
    expect(raced.filter((r) => r.duplicate)).toHaveLength(1);
    await post(b, { ...choice, option: 1 }, 409);
    const effect = await sync(5);
    expect(effect.court.black.rest.left).toBe(2);
    expect(effect.sideToMove).toBe("black");
    expect(effect.moves).toHaveLength(1);
    await post(b, { ...action(5), from: [0, 4], to: [0, 5] }, 200);
    expect((await sync(6)).court.black.rest.left).toBe(1);
    expect((await post(w, promote, 200)).duplicate).toBe(true);
    const attack = { ...action(6), from: [0, 1], to: [0, 5] };
    await post(w, attack, 200);
    expect((await post(w, attack, 200)).duplicate).toBe(true);
    await post(b, { ...action(7), from: [2, 7], to: [4, 6] }, 422);
    const end = await sync(7);
    expect(end.terminal.winner).toBe("white");
    expect(end.court.pending).toBeNull();
    expect(end.events.at(-1).message).toBe(end.result);
    expect((await stored()).court!.journal.map((e) => e.dice.length)).toEqual([
      2, 0, 0, 2,
    ]);
  } finally {
    await db.close();
    await Promise.all([w, b, guest].map((c) => c.dispose()));
  }
});
