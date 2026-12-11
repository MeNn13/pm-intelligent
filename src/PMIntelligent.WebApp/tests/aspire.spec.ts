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

test("GitHub issue editor keeps drafts, resolves conflicts and confirms the tracker write", async ({
  page,
  request,
}) => {
  const repository = "https://github.com/MeNn13/pm-intelligent";
  const trackerIssue = "http://127.0.0.1:4174/repos/MeNn13/pm-intelligent/issues/8";
  const writer = { Authorization: "Bearer fixture-write-token" };
  await registerEmployee(page);

  async function connect(token: string, name: string) {
    await page.getByRole("link", { name: "Добавить продукт" }).press("Enter");
    await page.getByLabel("Название продукта").fill(name);
    await page.getByLabel("URL репозитория").fill(repository);
    await page.getByLabel("Токен подключения").fill(token);
    await page.getByLabel("Токен подключения").press("Enter");
    await page.getByRole("link", { name: /^#8 / }).press("Enter");
    await page.getByRole("button", { name: "Редактировать задачу" }).press("Enter");
    await expect(page.getByLabel("Заголовок")).toBeFocused();
  }

  const title = page.getByLabel("Заголовок");
  const description = page.getByLabel("Описание");
  const state = (name: string) => page.getByRole("radio", { name, exact: true });
  const label = (name: string) =>
    page.getByRole("group", { name: "Метки" }).getByRole("checkbox", { name, exact: true });
  const assignee = (name: string) =>
    page.getByRole("group", { name: "Исполнители" }).getByRole("checkbox", { name, exact: true });
  const save = page.getByRole("button", { name: "Сохранить", exact: true });
  const readTracker = async () => {
    const response = await request.get(trackerIssue, { headers: writer });
    expect(response.ok()).toBe(true);
    return response.json();
  };

  await connect("fixture-read-token", "Подключение для чтения");
  await title.fill("Черновик при отказе");
  await state("Открыта").press("ArrowRight");
  await label("enhancement").press("Space");
  await assignee("bob").press("Space");
  await save.press("Enter");
  await expect(page.getByRole("alert")).toContainText("права токена");
  await expect(title).toHaveValue("Черновик при отказе");
  await expect(state("Закрыта")).toBeChecked();
  await expect(label("enhancement")).toBeChecked();
  await expect(assignee("bob")).toBeChecked();
  expect(await readTracker()).toMatchObject({
    title: "Уточнить релиз",
    state: "open",
    labels: [{ name: "bug" }],
    assignees: [{ login: "alice" }],
  });

  await connect("fixture-write-token", "Подключение для записи");
  await expect(label("bug")).toBeChecked();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await title.fill("Черновик заголовка");
  await description.fill("Новое описание.");
  const external = await request.patch(trackerIssue, {
    headers: writer,
    data: { title: "Внешний заголовок" },
  });
  expect(external.ok()).toBe(true);

  await save.press("Enter");
  await expect(page.getByRole("heading", { name: "Задача изменилась в GitHub" })).toBeFocused();
  await expect(page.getByText("Внешний заголовок", { exact: true })).toBeVisible();
  await expect(page.getByText("Черновик заголовка", { exact: true })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("radio", { name: "Мой черновик" }).press("Space");
  await page.getByRole("button", { name: "Сохранить выбранное" }).press("Enter");
  await expect(page.getByText("Изменения сохранены в GitHub.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "#8 Черновик заголовка" })).toBeVisible();
  const confirmed = await request.get(trackerIssue, { headers: writer });
  expect(confirmed.ok()).toBe(true);
  expect(await confirmed.json()).toMatchObject({
    title: "Черновик заголовка",
    body: "Новое описание.",
  });

  await page.getByRole("button", { name: "Редактировать задачу" }).press("Enter");
  await state("Открыта").press("ArrowRight");
  await label("bug").press("Space");
  await label("enhancement").press("Space");
  await assignee("alice").press("Space");
  await assignee("bob").press("Space");
  const metadataEdit = await request.patch(trackerIssue, {
    headers: writer,
    data: { labels: ["review"], assignees: [] },
  });
  expect(metadataEdit.ok()).toBe(true);

  await save.press("Enter");
  await expect(page.getByRole("heading", { name: "Задача изменилась в GitHub" })).toBeFocused();
  const labelConflict = page.getByRole("group", { name: "Метки" });
  await expect(labelConflict.getByText("review", { exact: true })).toBeVisible();
  await expect(labelConflict.getByText("enhancement", { exact: true })).toBeVisible();
  await labelConflict.getByRole("radio", { name: "Мой черновик" }).press("Space");
  const assigneeConflict = page.getByRole("group", { name: "Исполнители" });
  await expect(assigneeConflict.getByText("bob", { exact: true })).toBeVisible();
  await assigneeConflict.getByRole("radio", { name: "Мой черновик" }).press("Space");
  expect((await readTracker()).state).toBe("open");
  await page.getByRole("button", { name: "Сохранить выбранное" }).press("Enter");
  await expect(page.getByText("Изменения сохранены в GitHub.")).toBeVisible();
  expect(await readTracker()).toMatchObject({
    state: "closed",
    labels: [{ name: "enhancement" }],
    assignees: [{ login: "bob" }],
  });

  await page.getByRole("link", { name: "Задачи", exact: true }).press("Enter");
  await expect(page.getByRole("link", { name: /^#7 / })).toBeVisible();
  await expect(page.getByRole("link", { name: /^#8 / })).toHaveCount(0);
  await state("Открытые").press("ArrowRight");
  await page.getByRole("link", { name: /^#8 / }).press("Enter");
  await page.getByRole("button", { name: "Редактировать задачу" }).press("Enter");
  await state("Закрыта").press("ArrowLeft");
  await label("enhancement").press("Space");
  await assignee("bob").press("Space");
  await save.press("Enter");
  await expect(page.getByText("Изменения сохранены в GitHub.")).toBeVisible();
  expect(await readTracker()).toMatchObject({ state: "open", labels: [], assignees: [] });

  await page.getByRole("button", { name: "Редактировать задачу" }).press("Enter");
  await description.fill("Частично применённая правка.");
  await label("bug").press("Space");
  await assignee("alice").press("Space");
  await save.press("Enter");
  await expect(page.getByRole("alert")).toContainText("GitHub не подтвердил все изменения");
  await expect(label("bug")).toBeChecked();
  await expect(assignee("alice")).toBeChecked();
  expect(await readTracker()).toMatchObject({
    body: "Частично применённая правка.",
    labels: [],
    assignees: [],
  });
  const externalDescription = await request.patch(trackerIssue, {
    headers: writer,
    data: { body: "Описание уточнено в GitHub." },
  });
  expect(externalDescription.ok()).toBe(true);
  await save.press("Enter");
  await expect(page.getByText("Изменения сохранены в GitHub.")).toBeVisible();
  expect(await readTracker()).toMatchObject({
    body: "Описание уточнено в GitHub.",
    labels: [{ name: "bug" }],
    assignees: [{ login: "alice" }],
  });
  await page.getByRole("link", { name: "Задачи", exact: true }).press("Enter");
  await expect(page.getByRole("link", { name: /^#8 / })).toBeVisible();
});

const companyGitLab = "https://git.company.test:8443/tools/gitlab/pm/platform/company";
for (const [tracker, repository, issue] of [
  ["GitHub", "https://github.com/MeNn13/pm-intelligent", /^#7 /],
  ["GitLab", companyGitLab, /^#10 /],
] as const) {
  test(`admin restores ${tracker} issues after the connection token expires`, async ({
    page,
    request,
  }) => {
    await registerEmployee(page);
    const oldToken = `fixture-rotation-${randomUUID()}`;
    await page.getByRole("link", { name: "Добавить продукт" }).press("Enter");
    await page.getByLabel("Название продукта").fill(`${tracker} с заменой токена`);
    await page.getByLabel("URL репозитория").fill(repository);
    await page.getByLabel("Токен подключения").fill(oldToken);
    await page.getByLabel("Токен подключения").press("Enter");
    await expect(page.getByRole("link", { name: issue })).toBeVisible();
    const issuesUrl = page.url();

    const expiry = await request.post("http://127.0.0.1:4174/fixture/expire-token", {
      headers: { Authorization: `Bearer ${oldToken}` },
    });
    expect(expiry.status()).toBe(204);
    await page.reload();
    await expect(page.getByRole("alert")).toContainText(`${tracker} отклонил токен`);
    await page.getByRole("link", { name: "Подключение" }).press("Enter");
    await expect(page.getByRole("link", { name: repository })).toBeVisible();
    const replacement = page.getByLabel("Новый токен подключения");
    await expect(replacement).toHaveAttribute("type", "password");
    await replacement.fill("invalid-fixture-token");
    await replacement.press("Enter");
    await expect(page.getByRole("alert")).toContainText(`${tracker} отклонил токен`);
    await expect(replacement).toHaveValue("");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await replacement.fill("fixture-write-token");
    await replacement.press("Enter");
    await expect(page.getByRole("status")).toHaveText("Токен подключения обновлён.");
    await expect(replacement).toHaveValue("");
    await page.getByRole("link", { name: "Задачи", exact: true }).press("Enter");
    await expect(page).toHaveURL(issuesUrl);
    await expect(page.getByRole("link", { name: issue })).toBeVisible();
  });
}

for (const repositoryUrl of ["https://gitlab.com/pm/platform/cloud", companyGitLab]) {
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

test("company GitLab editor preserves drafts and confirms all five fields in the tracker", async ({
  page,
  request,
}) => {
  const trackerIssue =
    "http://127.0.0.1:4174/tools/gitlab/api/v4/projects/pm%2Fplatform%2Fcompany/issues/12";
  const headers = { "PRIVATE-TOKEN": "fixture-write-token" };
  const readTracker = async () => {
    const response = await request.get(trackerIssue, { headers });
    expect(response.ok()).toBe(true);
    return response.json();
  };
  const updateTrackerDescription = async (description: string) => {
    expect((await request.put(trackerIssue, { headers, data: { description } })).ok()).toBe(true);
  };
  await registerEmployee(page);
  await page.getByRole("link", { name: "Добавить продукт" }).press("Enter");
  await page.getByLabel("Название продукта").fill("Корпоративный GitLab");
  await page.getByLabel("URL репозитория").fill(companyGitLab);
  await page.getByLabel("Токен подключения").fill(headers["PRIVATE-TOKEN"]);
  await page.getByLabel("Токен подключения").press("Enter");
  await page.getByRole("radio", { name: "Открытые" }).press("ArrowRight");
  await page.getByRole("link", { name: /^#12 / }).press("Enter");

  const edit = page.getByRole("button", { name: "Редактировать задачу" });
  const title = page.getByLabel("Заголовок");
  const description = page.getByLabel("Описание");
  const state = (name: string) => page.getByRole("radio", { name, exact: true });
  const selection = (group: string, name: string) =>
    page.getByRole("group", { name: group }).getByRole("checkbox", { name, exact: true });
  const save = page.getByRole("button", { name: "Сохранить", exact: true });
  const saved = page.getByText("Изменения сохранены в GitLab.");

  await edit.press("Enter");
  await expect(title).toBeFocused();
  await expect(selection("Метки", "bug")).toBeChecked();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await title.fill("Отклонённый заголовок");
  await state("Закрыта").press("ArrowLeft");
  await selection("Метки", "bug").press("Space");
  await selection("Метки", "Bug").press("Space");
  await selection("Исполнители", "alice").press("Space");
  await selection("Исполнители", "bob").press("Space");
  await save.press("Enter");
  await expect(page.getByRole("alert")).toContainText("GitLab не подтвердил все изменения");
  await expect(title).toHaveValue("Отклонённый заголовок");
  await expect(state("Открыта")).toBeChecked();
  await expect(selection("Метки", "Bug")).toBeChecked();
  await expect(selection("Исполнители", "bob")).toBeChecked();
  await expect(saved).toHaveCount(0);
  expect(await readTracker()).toMatchObject({ title: "Согласовать план", state: "closed" });

  await updateTrackerDescription("Обновлено в GitLab.");
  await title.fill("  Уточнить план  ");
  await save.press("Enter");
  await expect(saved).toBeVisible();
  expect(await readTracker()).toMatchObject({
    title: "Уточнить план",
    description: "Обновлено в GitLab.",
    state: "opened",
    labels: ["Bug"],
    assignees: [{ id: 22, username: "bob" }],
  });

  await edit.press("Enter");
  await description.fill("Описание из черновика.\n");
  await state("Открыта").press("ArrowRight");
  await selection("Метки", "Bug").press("Space");
  await selection("Исполнители", "bob").press("Space");
  await updateTrackerDescription("Параллельная правка GitLab.");
  await save.press("Enter");
  await expect(page.getByRole("heading", { name: "Задача изменилась в GitLab" })).toBeFocused();
  await expect(page.getByText("Параллельная правка GitLab.", { exact: true })).toBeVisible();
  await expect(page.getByText("Описание из черновика.", { exact: true })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect((await readTracker()).state).toBe("opened");
  await page.getByRole("radio", { name: "Мой черновик" }).press("Space");
  await page.getByRole("button", { name: "Сохранить выбранное" }).press("Enter");
  await expect(saved).toBeVisible();
  expect(await readTracker()).toMatchObject({
    title: "Уточнить план",
    description: "Описание из черновика.",
    state: "closed",
    labels: [],
    assignees: [],
  });
});
