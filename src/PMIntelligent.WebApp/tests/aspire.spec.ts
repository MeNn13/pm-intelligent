import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("employee registers locally and signs in again through Keycloak", async ({
  page,
  context,
}) => {
  const username = `employee-${randomUUID()}`;
  const password = randomUUID();
  await page.goto("/");
  expect((await page.request.get("/api/products")).status()).toBe(401);
  await page.getByRole("link", { name: "Войти через Keycloak" }).click();
  await page.getByRole("link", { name: "Register" }).click();
  await page.locator("#firstName").fill("Test");
  await page.locator("#lastName").fill("Employee");
  await page.locator("#email").fill(`${username}@example.test`);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(password);
  await page.locator("#password-confirm").fill(password);
  await page.getByRole("button", { name: "Register" }).click();
  const empty = page.getByText("У вас пока нет доступных продуктов.");
  await expect(empty).toBeVisible();

  await context.clearCookies();
  await page.reload();
  await page.getByRole("link", { name: "Войти через Keycloak" }).click();
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(password);
  await page.locator("#kc-login").click();
  await expect(empty).toBeVisible();
});
