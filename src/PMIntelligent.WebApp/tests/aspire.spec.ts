import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("employee signs in through Keycloak, connects GitHub and opens an issue", async ({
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

  await page.getByRole("link", { name: "Добавить продукт" }).press("Enter");
  await page.getByLabel("Название продукта").fill("PM Intelligent");
  await page.getByLabel("URL репозитория").fill("https://github.com/MeNn13/pm-intelligent");
  const token = page.getByLabel("Токен GitHub");
  await token.fill("invalid-fixture-token");
  await token.press("Enter");
  await expect(page.getByRole("alert")).toContainText("GitHub отклонил токен");
  expect(await (await page.request.get("/api/products")).json()).toEqual([]);
  await token.fill("fixture-read-token");
  await token.press("Enter");
  await page.getByRole("link", { name: "Доступ" }).press("Enter");
  await expect(
    page.getByRole("combobox", { name: `Роль Test Employee (${username})` }),
  ).toHaveValue("admin");
  await page.getByRole("link", { name: "Задачи", exact: true }).press("Enter");
  await page.getByRole("link", { name: "#7 Подключить GitHub и прочитать issue" }).press("Enter");
  await expect(page.getByText("Сотрудник открывает существующую задачу.")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "#7 Подключить GitHub и прочитать issue" }),
  ).toBeVisible();
  const original = "https://github.com/MeNn13/pm-intelligent/issues/7";
  await page.route(original, (route) => route.fulfill({ body: "GitHub issue" }));
  await page.getByRole("link", { name: "Открыть в GitHub" }).press("Enter");
  await expect(page).toHaveURL(original);
});
