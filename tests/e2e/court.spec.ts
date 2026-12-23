import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { council } from "../courtFixture";
test("choosing another opponent resets the pilot", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("checkbox", { name: /Court Decisions/ });
  await expect(box).not.toBeChecked();
  await box.check();
  await page.getByRole("button", { name: /Play computer/ }).click();
  await expect(page.getByText("Piece histories")).toBeVisible();
  await page.getByText("Choose opponent").click();
  await page.getByRole("button", { name: /Play here/ }).click();
  await expect(page.getByText("Piece histories")).toHaveCount(0);
});
for (const touch of [false, true]) {
  test.describe(touch ? "touch" : "keyboard", () => {
    test.use({
      hasTouch: touch,
      viewport: touch
        ? { width: 375, height: 812 }
        : { width: 1280, height: 900 },
    });
    test("reload a pending decision and cancel without breaking leave", async ({
      page,
    }) => {
      const game = council();
      await page.goto("/");
      await page.evaluate(
        (save) => localStorage.setItem("chess:local-game:v1", save),
        JSON.stringify({
          game,
          mode: "computer",
          difficulty: "easy",
          history: { start: game, completed: [] },
        }),
      );
      await page.reload();
      const leave = page.getByRole("button", { name: /Grant leave/ });
      await expect(leave).toBeVisible();
      await page.reload();
      await expect(
        page.getByRole("heading", { name: "The wounded knight" }),
      ).toBeFocused();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const scan = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(
        scan.violations
          .filter((v) => ["critical", "serious"].includes(v.impact!))
          .map((v) => v.id),
      ).toEqual([]);
      await page.screenshot({
        path: test
          .info()
          .outputPath(touch ? "court-mobile.png" : "court-desktop.png"),
        fullPage: true,
      });
      const square = (name: string) =>
        page.locator('[data-square="' + name + '"]');
      if (touch) await leave.tap();
      else {
        await page.keyboard.press("Tab");
        await expect(leave).toBeFocused();
        await page.keyboard.press("Enter");
      }
      await expect(page.getByText(/on leave · 2/)).toBeVisible();
      if (touch) await square("c4").tap();
      else await square("c4").press("Enter");
      page.once("dialog", (d) => d.dismiss());
      if (touch) await square("d6").tap();
      else await square("d6").press("Enter");
      await page.reload();
      await expect(page.getByText(/on leave · 2/)).toBeVisible();
      await square("a3").click();
      await square("a5").click();
      await page.getByRole("button", { name: /Attack a5/ }).click();
      await expect(
        page.getByText("White to Move", { exact: true }),
      ).toBeVisible({ timeout: 15000 });
      await page.getByRole("button", { name: "Undo" }).click();
      await expect(leave).toBeVisible();
    });
  });
}
test("supported ally and forced march preview, cancel, reload and commit", async ({
  page,
}) => {
  const game = council("crown");
  game.court!.white.trust = 1;
  game.court!.deeds[game.pieceIds[4][2]!].supported = 0;
  await page.goto("/");
  await page.evaluate(
    (save) => localStorage.setItem("chess:local-game:v1", save),
    JSON.stringify({
      game,
      mode: "computer",
      difficulty: "easy",
      history: { start: game, completed: [] },
    }),
  );
  await page.reload();
  await expect(
    page.getByRole("button", { name: /Ask for volunteers.*c4/ }),
  ).toBeEnabled();
  await page.screenshot({
    path: test.info().outputPath("court-crown.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: /Order a forced march.*a3/ }).click();
  const inspect = async () => {
    await page.locator('[data-square="a3"]').click();
    await page.locator('[data-square="a5"]').click();
    await expect(page.getByText(/Forced march included/)).toBeVisible();
  };
  await inspect();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.reload();
  await expect(page.getByText(/Trust · White 1/)).toBeVisible();
  await inspect();
  await page.screenshot({
    path: test.info().outputPath("court-march.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: /Attack a5/ }).click();
  await expect(page.getByText(/Trust · White 0/)).toBeVisible();
});
