import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function registerEmployee(page: Page) {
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
  await expect(page.getByText("У вас пока нет доступных продуктов.")).toBeVisible();
  return { username, password };
}

test("employee signs in through Keycloak, connects GitHub and opens an issue", async ({
  page,
  context,
}) => {
  const { username, password } = await registerEmployee(page);

  await context.clearCookies();
  await page.reload();
  await page.getByRole("link", { name: "Войти через Keycloak" }).click();
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(password);
  await page.locator("#kc-login").click();
  await expect(page.getByText("У вас пока нет доступных продуктов.")).toBeVisible();

  await page.getByRole("link", { name: "Добавить продукт" }).press("Enter");
  await page.getByLabel("Название продукта").fill("PM Intelligent");
  await page.getByLabel("URL репозитория").fill("https://github.com/MeNn13/pm-intelligent");
  const token = page.getByLabel("Токен подключения");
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

for (const repositoryUrl of [
  "https://gitlab.com/pm/platform/cloud",
  "https://git.company.test:8443/tools/gitlab/pm/platform/company",
]) {
  test(`employee connects ${repositoryUrl} and opens a closed issue`, async ({ page }) => {
    await registerEmployee(page);
    await page.getByRole("link", { name: "Добавить продукт" }).press("Enter");
    const name = page.getByLabel("Название продукта");
    const url = page.getByLabel("URL репозитория");
    const token = page.getByLabel("Токен подключения");
    await name.fill("Планирование");
    await url.fill(repositoryUrl);
    await token.fill("invalid-fixture-token");
    await token.press("Enter");
    await expect(page.getByRole("alert")).toContainText("GitLab отклонил токен");
    await expect(name).toHaveValue("Планирование");
    await expect(url).toHaveValue(repositoryUrl);
    await expect(token).toHaveValue("");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await token.fill("fixture-read-token");
    await token.press("Enter");
    await expect(page.getByRole("link", { name: "#10 Спланировать релиз" })).toBeVisible();
    await page.getByRole("link", { name: "Следующая" }).press("Enter");
    await expect(page.getByRole("link", { name: "#11 Уточнить сроки" })).toBeVisible();
    await page.getByRole("link", { name: "Предыдущая" }).press("Enter");
    await expect(page.getByRole("link", { name: "#10 Спланировать релиз" })).toBeVisible();
    await page.getByRole("radio", { name: "Открытые" }).press("ArrowRight");
    await page.getByRole("link", { name: "#12 Согласовать план" }).press("Enter");
    await expect(page.getByText("План согласован.")).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    const original = `${repositoryUrl}/-/issues/12`;
    await page.route(original, (route) => route.fulfill({ body: "GitLab issue" }));
    await page.getByRole("link", { name: "Открыть в GitLab" }).press("Enter");
    await expect(page).toHaveURL(original);
  });
}
