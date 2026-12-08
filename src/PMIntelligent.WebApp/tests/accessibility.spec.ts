import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("the home page has no axe violations", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "PM Intelligent" })).toBeVisible();

  const { violations } = await new AxeBuilder({ page }).analyze();

  expect(violations).toEqual([]);
});
