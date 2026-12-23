import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createGameState, submitMove } from "@/lib/game";
import type { GameState } from "@/lib/game/types";
import { KINGS, boardFixture, unitAt } from "../fixtures";

const square = (page: Page, name: string) =>
  page.locator(`[data-square="${name}"]`);
const move = async (page: Page, from: string, to: string) => {
  await square(page, from).click();
  await square(page, to).click();
};
const seedSave = (page: Page, game: GameState) =>
  page.addInitScript(
    (save) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("chess:local-game:v1", save);
    },
    JSON.stringify({
      mode: "local",
      difficulty: "normal",
      game,
      history: { start: game, completed: [] },
    }),
  );

test("pieces show HP, a selection shows odds, and a battle shows its dice", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Play here/ }).click();
  await expect(square(page, "e2")).toHaveAttribute(
    "aria-label",
    /White pawn, 3 of 3 HP, attack 3, defence 1/,
  );
  // Full-strength pieces carry no HP marker on the board itself.
  await expect(page.locator("[data-square] [data-hp]")).toHaveCount(0);
  const panel = page.getByRole("region", { name: "Battle" });
  await expect(
    panel.getByRole("meter", { name: "White king HP" }),
  ).toHaveAttribute("aria-valuenow", "16");
  await move(page, "e2", "e4");
  await move(page, "d7", "d5");
  await square(page, "e4").click();
  await expect(square(page, "d5")).toHaveAttribute(
    "aria-label",
    /Black pawn, legal destination, .*72% to defeat/,
  );
  await expect(panel).toContainText(
    "Black pawn on d5 (3 HP): 72% defeat, 0% wound, 28% repelled; 3–7 damage.",
  );
  await square(page, "d5").click();
  await page.getByRole("button", { name: "Attack d5" }).click();
  await expect(panel).toContainText("White pawn attacks Black pawn on d5");
  await expect(panel).toContainText(/Attack: rolled [1-6] \+ 3 = \d/);
  await expect(panel).toContainText(
    /Defender (defeated|wounded)|Attack repelled/,
  );
  await expect(page.getByText("Black to Move", { exact: true })).toBeVisible();
  await expect(page.getByText("Check!")).toHaveCount(0);
  // The battle changed someone's HP or removed a piece, and a reload keeps it.
  const saved = () =>
    page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("chess:local-game:v1")!).game.battle
          .units,
    );
  const before = await saved();
  expect(JSON.stringify(before)).not.toBe(
    JSON.stringify(createGameState(1).battle.units),
  );
  await page.reload();
  await expect(page.getByText("Your game has been restored.")).toBeVisible();
  expect(await saved()).toEqual(before);
  await expect(panel).toContainText("White pawn attacks Black pawn on d5");
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    results.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    ),
  ).toEqual([]);
});

test("defeating the king ends the game, on a phone-sized screen", async ({
  page,
}) => {
  // A queen beside a king on its last HP; pick a seed whose dice land.
  let game: GameState | undefined;
  for (let seed = 1; !game; seed++) {
    const s = boardFixture([...KINGS, ["Q", [1, 4]]], "white", seed);
    unitAt(s, [0, 4]).hp = 1;
    if (
      submitMove(s, { from: [1, 4], to: [0, 4], side: "white" }).state.terminal
    )
      game = s;
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await seedSave(page, game);
  await page.goto("/");
  await expect(page.getByText("Your game has been restored.")).toBeVisible();
  await expect(square(page, "e8")).toHaveAttribute(
    "aria-label",
    /Black king, 1 of 16 HP/,
  );
  await move(page, "e7", "e8");
  await page.getByRole("button", { name: "Attack e8" }).click();
  await expect(page.getByText("Game Over", { exact: true })).toBeVisible();
  await expect(page.getByRole("status").first()).toContainText(
    "The black king has fallen. White wins.",
  );
  await expect(page.getByRole("region", { name: "Battle" })).toContainText(
    "Defender defeated",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

for (const margin of [0, 1]) {
  test(
    "Keyboard combat, focus and single announcement at margin " + margin,
    async ({ page }) => {
      let game: GameState;
      for (let seed = 1; ; seed++) {
        game = boardFixture(
          [...KINGS, ["P", [3, 4]], ["q", [2, 5]]],
          "white",
          seed,
        );
        const b = submitMove(game, { side: "white", from: [3, 4], to: [2, 5] })
          .state.battle.last!;
        if (b.attackTotal - b.defenceTotal === margin) break;
      }
      await seedSave(page, game);
      await page.goto("/");
      await square(page, "e5").focus();
      for (const key of ["Enter", "ArrowUp", "ArrowRight", "Enter", "Escape"])
        await page.keyboard.press(key);
      await expect(square(page, "f6")).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("heading", { name: /Attack preview/ }),
      ).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(
        page.getByRole("button", { name: "Attack f6" }),
      ).toBeFocused();
      await page.getByRole("status").evaluate((el) => {
        const observer = new MutationObserver(() =>
          el.setAttribute(
            "data-count",
            String(Number(el.getAttribute("data-count")) + 1),
          ),
        );
        observer.observe(el, {
          childList: true,
          subtree: true,
          characterData: true,
        });
      });
      await page.keyboard.press("Enter");
      await expect(square(page, "f6")).toBeFocused();
      await page.getByRole("button", { name: "Skip animation" }).click();
      await expect(page.locator('[data-motion="reduced"]')).toHaveCount(1);
      const result = page.locator("[data-battle]");
      await result.locator("summary").click();
      await expect(result).toContainText(
        margin
          ? "Minimum hit raises damage to 3"
          : "Defender wins ties. Repel costs attacker 1 HP",
      );
      await expect(result).toContainText(
        margin ? "Defender HP 9 → 6" : "Attacker HP 3 → 2",
      );
      await expect(page.getByRole("status")).toHaveAttribute("data-count", "1");
      await page.screenshot({
        path: "test-results/detail-" + margin + ".png",
        fullPage: true,
      });
    },
  );
}

test.describe("Touch", () => {
  test.use({ hasTouch: true, reducedMotion: "reduce" });
  for (const width of [360, 390, 640, 1280]) {
    test("King preview at " + width, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      const game = boardFixture([...KINGS, ["Q", [1, 4]]]);
      unitAt(game, [0, 4]).hp = 3;
      unitAt(game, [1, 4]).hp = 1;
      await seedSave(page, game);
      await page.goto("/");
      await square(page, "e7").tap();
      await square(page, "e8").tap();
      const panel = page.getByRole("region", { name: "Attack preview" });
      await expect(panel).toContainText(
        /Defeat 30\/36.*Wound 0\/36.*Repel 6\/36/,
      );
      await expect(panel).toContainText("Repel kills");
      await expect(page.locator("[data-battle]")).toHaveCount(0);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: "test-results/preview-" + width + ".png",
        fullPage: true,
      });
      await page.getByRole("button", { name: "Attack e8" }).tap();
      await expect(page.locator("[data-battle]")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Skip animation" }),
      ).toBeDisabled();
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(
        0,
      );
    });
  }
  test("attack promotion remains cancellable", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await seedSave(
      page,
      boardFixture([...KINGS, ["P", [1, 0]], ["p", [0, 1]]]),
    );
    await page.goto("/");
    await square(page, "a7").tap();
    await square(page, "b8").tap();
    const choose = page.getByRole("button", { name: "Choose promotion" });
    await choose.tap();
    await page.getByLabel("Promote pawn to").selectOption("n");
    await page.getByRole("button", { name: "Cancel" }).tap();
    await expect(square(page, "a7")).toHaveAttribute("aria-pressed", "true");
    await choose.tap();
    await page.getByLabel("Promote pawn to").selectOption("n");
    await page.getByRole("button", { name: "Attack", exact: true }).tap();
    await expect(page.locator("[data-battle]")).toBeVisible();
    await expect(square(page, "b8")).toBeFocused();
  });
});

test("compact feedback ends without moving focus or shifting expanded history", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Play here/ }).click();
  await page.getByLabel("Feedback").selectOption("compact");
  await move(page, "e2", "e4");
  await move(page, "d7", "d5");
  await move(page, "e4", "d5");
  const violations = (
    await new AxeBuilder({ page })
      .include('[aria-label="Attack preview"]')
      .analyze()
  ).violations;
  expect(
    violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")),
  ).toEqual([]);
  await page.evaluate(() =>
    document.addEventListener(
      "animationstart",
      (e) => (document.body.dataset.animation = e.animationName),
    ),
  );
  await page.getByRole("button", { name: "Attack d5" }).click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-animation",
    "combatPulse",
  );
  await expect(
    page.getByRole("button", { name: "Skip animation" }),
  ).toBeDisabled();
  await expect(square(page, "d5")).toBeFocused();
  const history = page.getByText("Move History", { exact: true }).locator("..");
  const height = (await history.boundingBox())!.height;
  await history.getByText("Rolls & damage").click();
  expect((await history.boundingBox())!.height).toBe(height);
  await page.reload();
  await expect(history.getByText("Rolls & damage")).toBeVisible();
  await expect(page.getByRole("status")).toBeEmpty();
});
