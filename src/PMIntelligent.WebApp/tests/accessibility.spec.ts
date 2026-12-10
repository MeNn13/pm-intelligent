import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("anonymous visitor can reach corporate sign-in by keyboard", async ({ page }) => {
  await page.route("**/api/products", (route) => route.fulfill({ status: 401 }));
  await page.goto("/");
  const login = page.getByRole("link", { name: "Войти через Keycloak" });
  await expect(login).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(login).toBeFocused();
  await expect(login).toHaveAttribute("href", "/auth/login");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("employee can navigate the empty catalog by keyboard", async ({ page }) => {
  await page.route("**/api/products", (route) => route.fulfill({ json: [] }));
  await page.goto("/");
  await expect(page.getByText("У вас пока нет доступных продуктов.")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Все продукты" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Все продукты" })).toBeFocused();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
