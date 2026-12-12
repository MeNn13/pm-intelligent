import { productGit } from "../data/productGit.js";
import { labelNames, shortDate, statuses } from "../data/workspace.js";

const sectionDescriptions = {
  home: "Быстрые переходы и ваши открытые задачи.",
  projects: "Доступные проекты, репозитории и активность разработки.",
  account: "Профиль, параметры безопасности и редактирование аккаунта.",
  assistant: "Чат по проекту с отдельными сессиями.",
  tasks: "Список задач, канбан и фильтры по проекту, состоянию и исполнителю.",
  sprint: "Роадмап разработки, зависимости задач и итоги спринта.",
  settings: "Параметры проектов, интеграций и доступа.",
  integrations: "Подключения к GitHub и GitLab.",
  participation: "Сотрудники, приглашения и роли рабочего пространства.",
};

export function workspaceSearchEntries({ participation, workspace, account, assistantProject }) {
  const { products, taskProducts, isAdmin } = participation;
  const entries = [
    { id: "home", title: "Главная", detail: "Раздел", screen: { view: "home" } },
    { id: "projects", title: "Проекты", detail: "Раздел", screen: { view: "projects" } },
    {
      id: "account",
      title: "Настройки аккаунта",
      detail: account.name,
      text: account.email,
      screen: { view: "account" },
    },
  ];
  if (participation.assistantProducts.length) {
    entries.push({
      id: "assistant",
      title: "ИИ-менеджер",
      detail: "Раздел",
      screen: { view: "assistant" },
    });
  }
  if (isAdmin || taskProducts.length) {
    entries.push(
      { id: "tasks", title: "Задачи", detail: "Раздел", screen: { view: "allIssues" } },
      { id: "sprint", title: "Спринт", detail: "Роадмап и итоги", screen: { view: "sprint" } },
    );
  }
  for (const product of products) {
    const screen = { view: "product", projectName: product.name };
    entries.push({
      id: product.repositoryUrl,
      title: product.name,
      detail: "Проект",
      description: product.summary,
      text: [product.summary, product.tracker, product.repository].join(" "),
      screen,
    });
    if (!taskProducts.includes(product)) continue;
    for (const issue of product.issues) {
      entries.push({
        id: `${product.repositoryUrl}#${issue.number}`,
        title: issue.title,
        detail: `${product.name} · #${issue.number} · ${statuses[issue.state]}`,
        text: [
          issue.description,
          issue.deadline,
          ...issue.assignees,
          ...issue.labels.map((label) => labelNames[label] ?? label),
          ...(issue.gitLinks ?? []).map(({ label }) => label),
        ].join(" "),
        task: { projectName: product.name, issueNumber: issue.number },
        assistant: {
          kind: "issue",
          id: issue.number,
          projectName: product.name,
          state: issue.state,
        },
      });
    }
    const { reviews, releases } = productGit(product.repositoryUrl);
    for (const review of reviews) {
      const reference =
        product.tracker === "GitLab" ? `MR !${review.number}` : `PR #${review.number}`;
      entries.push({
        id: `${product.repositoryUrl}:${reference}`,
        title: review.title,
        detail: `${product.name} · ${reference}`,
        category: "git",
        description: `${review.state === "merged" ? "Влито" : "Открыто"} · ${shortDate(review.date)}`,
        openLabel: product.tracker === "GitLab" ? "Перейти к MR" : "Перейти к PR",
        assistant: { kind: "review", id: review.number, projectName: product.name },
        text: review.date,
        screen: { ...screen, target: `${product.repositoryUrl}:${reference}` },
      });
    }
    for (const release of releases) {
      entries.push({
        id: `${product.repositoryUrl}:${release.tag}`,
        title: `${release.tag} · ${release.title}`,
        detail: `${product.name} · Релиз`,
        category: "git",
        description: `Выпущен ${shortDate(release.date)}`,
        openLabel: "Перейти к релизу",
        assistant: { kind: "release", id: release.tag, projectName: product.name },
        text: release.date,
        screen: { ...screen, target: `${product.repositoryUrl}:${release.tag}` },
      });
    }
  }
  if (isAdmin) {
    const roles = { view: "settings", section: "participation" };
    entries.push(
      {
        id: "settings",
        title: "Настройки системы",
        detail: "Раздел",
        screen: { view: "settings" },
      },
      {
        id: "integrations",
        title: "Интеграции",
        detail: "Настройки",
        text: "GitHub GitLab",
        screen: { view: "settings", section: "integrations" },
      },
      { id: "participation", title: "Пользователи и роли", detail: "Настройки", screen: roles },
      ...Object.values(workspace.employees).map((person) => ({
        id: `employee:${person.id}`,
        title: person.name,
        detail: "Пользователь",
        text: person.email,
        screen: { ...roles, target: `employee:${person.id}` },
      })),
      ...workspace.roles.map((role) => ({
        id: `role:${role.id}`,
        title: role.name,
        detail: "Роль",
        screen: { ...roles, target: `role:${role.id}` },
      })),
    );
  }
  return entries.map((entry) => {
    if (entry.assistant) return entry;
    const description = entry.description ?? sectionDescriptions[entry.id];
    const source = taskProducts.find(
      (product) => product.repositoryUrl === entry.id && participation.canAskAbout(product),
    );
    const projectName = source?.name ?? assistantProject;
    return {
      ...entry,
      description,
      assistant: projectName
        ? {
            kind: "result",
            id: entry.id,
            projectName,
            title: entry.title,
            detail: entry.detail,
            description,
          }
        : undefined,
    };
  });
}

function normalize(text) {
  return text.toLocaleLowerCase("ru").replaceAll("ё", "е");
}

export function searchWorkspace(entries, query) {
  const words = normalize(query.trim()).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return entries.filter(({ title, detail, text }) => {
    const value = normalize([title, detail, text].join(" "));
    return words.every((word) => value.includes(word));
  });
}
