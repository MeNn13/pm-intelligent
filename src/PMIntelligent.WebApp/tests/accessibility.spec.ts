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

test("employee connects GitHub and opens the original issue with the keyboard", async ({
  page,
}) => {
  const product = {
    id: "product-1",
    name: "Планирование",
    repositoryUrl: "https://github.com/acme/planning",
    role: "admin",
  };
  const base = `**/api/products/${product.id}`;
  let created = false;
  await page.route("**/api/products", (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: created ? [product] : [] });
    if (route.request().postDataJSON().token === "invalid") {
      return route.fulfill({ status: 422, json: { code: "githubInvalidToken" } });
    }
    created = true;
    return route.fulfill({ status: 201, json: product });
  });
  await page.route(base, (route) => route.fulfill({ json: product }));
  await page.route(`${base}/issues?*`, async (route) => {
    await expect(page.getByText("Загрузка…", { exact: true })).toBeVisible();
    const query = new URL(route.request().url()).searchParams;
    if (query.get("state") === "closed")
      return route.fulfill({ json: { issues: [], hasNextPage: false } });
    if (query.get("page") === "2")
      return route.fulfill({ status: 502, json: { code: "githubUnavailable" } });
    return route.fulfill({
      json: { issues: [{ number: 7, title: "Уточнить сроки" }], hasNextPage: true },
    });
  });
  const original = `${product.repositoryUrl}/issues/7`;
  await page.route(`${base}/issues/7`, (route) =>
    route.fulfill({
      json: {
        number: 7,
        title: "Уточнить сроки",
        state: "open",
        description: "Проверить даты",
        url: original,
      },
    }),
  );
  await page.route(original, (route) => route.fulfill({ body: "Original issue" }));
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Добавить продукт" })).toBeVisible();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Добавить продукт" })).toBeFocused();
  await page.keyboard.press("Enter");
  const name = page.getByLabel("Название продукта");
  await expect(name).toBeVisible();
  await name.fill(product.name);
  await page.getByLabel("URL репозитория").fill(product.repositoryUrl);
  const token = page.getByLabel("Токен подключения");
  await token.fill("invalid");
  await token.press("Enter");
  await expect(page.getByRole("alert")).toContainText("GitHub отклонил токен");
  await expect(name).toHaveValue(product.name);
  await expect(page.getByLabel("URL репозитория")).toHaveValue(product.repositoryUrl);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await token.fill("valid");
  await token.press("Enter");

  const issue = page.getByRole("link", { name: "#7 Уточнить сроки" });
  await expect(issue).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("link", { name: "Следующая" }).press("Enter");
  await expect(page.getByRole("alert")).toContainText("GitHub временно недоступен");
  await page.getByRole("link", { name: "Предыдущая" }).press("Enter");
  await page.getByRole("radio", { name: "Открытые" }).press("ArrowRight");
  await expect(page.getByText("На этой странице нет задач.")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Закрытые" })).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(issue).toBeVisible();
  await page.getByRole("link", { name: "Подключение" }).press("Enter");
  await expect(page.getByRole("link", { name: product.repositoryUrl })).toBeVisible();
  await page.getByRole("link", { name: "Задачи", exact: true }).press("Enter");
  await issue.press("Enter");
  await expect(page.getByText("Проверить даты")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Проверить даты")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("link", { name: "Открыть в GitHub" }).press("Enter");
  await expect(page).toHaveURL(original);
});

test("admin finds an employee and manages product access by keyboard", async ({ page }) => {
  const product = { id: "product-1", name: "Планирование", role: "admin" };
  const admin = { id: "owner", name: "Админ продукта" };
  const employee = { id: "employee-1", name: "Анна", username: "anna" };
  const base = `**/api/products/${product.id}`;
  let role: string | undefined;
  await page.route("**/api/products", (route) => route.fulfill({ json: [product] }));
  await page.route(base, (route) => route.fulfill({ json: product }));
  await page.route(`${base}/issues?*`, (route) =>
    route.fulfill({ json: { issues: [], hasNextPage: false } }),
  );
  await page.route(`${base}/access`, (route) =>
    route.fulfill({
      json: [{ employee: admin, role: "admin" }, ...(role ? [{ employee, role }] : [])],
    }),
  );
  await page.route(`${base}/access/employees?q=anna`, (route) =>
    route.fulfill({ json: [employee] }),
  );
  await page.route(`${base}/access/${employee.id}`, (route) => {
    role = route.request().method() === "DELETE" ? undefined : route.request().postDataJSON().role;
    return route.fulfill({ status: 204 });
  });
  await page.goto(`/#products/${product.id}/issues`);
  const access = page.getByRole("link", { name: "Доступ" });
  await expect(page.getByRole("heading", { name: product.name })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(access).toBeFocused();
  await page.keyboard.press("Enter");
  const search = page.getByLabel("Имя или логин сотрудника");
  await search.fill("anna");
  await search.press("Enter");
  const roleField = page.getByRole("combobox", { name: "Роль Анна (anna)" });
  await expect(roleField).toHaveValue("reader");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await roleField.press("ArrowDown");
  await page.getByRole("button", { name: "Выдать доступ Анна (anna)" }).press("Enter");
  await expect(page.getByRole("button", { name: "Сохранить роль Анна (anna)" })).toBeVisible();
  await expect(roleField).toHaveValue("editor");
  await roleField.press("Home");
  await page.getByRole("button", { name: "Сохранить роль Анна (anna)" }).press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "Роль сохранена." })).toBeVisible();
  expect(role).toBe("reader");
  await page.getByRole("button", { name: "Отозвать доступ Анна (anna)" }).press("Enter");
  await expect(roleField).toHaveCount(0);
  await expect(search).toBeFocused();
  expect(role).toBeUndefined();
});

test("reader cannot open access management and a revoked product leaves the catalog", async ({
  page,
}) => {
  const product = { id: "product-1", name: "Планирование", role: "reader" };
  let revoked = false;
  await page.route("**/api/products", (route) => route.fulfill({ json: revoked ? [] : [product] }));
  await page.route(`**/api/products/${product.id}`, (route) =>
    revoked ? route.fulfill({ status: 404 }) : route.fulfill({ json: product }),
  );
  await page.goto(`/#products/${product.id}/access`);
  await expect(page.getByRole("alert")).toHaveText("У вас нет прав управлять доступом.");
  await expect(page.getByRole("link", { name: "Доступ" })).toHaveCount(0);
  await page.getByRole("link", { name: "Все продукты" }).press("Enter");
  await expect(page.getByRole("link", { name: product.name })).toBeVisible();
  revoked = true;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("У вас пока нет доступных продуктов.")).toBeVisible();
  await page.goto(`/#products/${product.id}/issues`);
  await expect(page.getByRole("alert")).toHaveText("Запрошенная страница недоступна.");
  await expect(page.getByRole("heading", { name: product.name })).toHaveCount(0);
});
