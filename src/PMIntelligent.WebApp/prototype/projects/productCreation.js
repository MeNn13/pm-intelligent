import { demoToday, gitServices, products as demoProducts } from "../data/workspace.js";

const inaccessibleDemoRepository = "demo/no-access";

function parseRepository(tracker, repository) {
  const { host } = gitServices[tracker];
  let url;
  try {
    url = new URL(repository.trim());
  } catch {
    return null;
  }

  const path = url.pathname.replace(/\/$/, "").replace(/\.git$/, "");
  const segments = path.slice(1).split("/");
  if (
    url.protocol !== "https:" ||
    url.host !== host ||
    url.username ||
    url.password ||
    segments.length < 2 ||
    segments.some((segment) => !segment || segment === "-" || /%2f|%5c/i.test(segment)) ||
    (tracker === "GitHub" && segments.length !== 2)
  ) {
    return null;
  }

  return { repositoryUrl: `https://${host}${path}`, segments };
}

function repositoryKey(tracker, url) {
  return tracker === "GitHub" ? url.toLowerCase() : url;
}

export function createProduct(workspace, draft) {
  const { tracker, repository } = draft;
  const name = draft.name.trim();
  const { projects, connections, ready } = workspace;
  const [first, ...otherProjects] = projects;
  const catalog = ready ? projects : otherProjects;

  if (!name) return { error: { field: "name", message: "Укажите название проекта." } };
  if (catalog.some((project) => project.name.toLowerCase() === name.toLowerCase())) {
    return { error: { field: "name", message: "Проект с таким названием уже есть." } };
  }
  if (!Object.hasOwn(gitServices, tracker) || !connections[tracker]) {
    return { error: { field: "tracker", message: "Выберите настроенную интеграцию." } };
  }

  const normalized = parseRepository(tracker, repository);
  if (!normalized) {
    return {
      error: {
        field: "repository",
        message: `Укажите HTTPS-адрес репозитория на ${gitServices[tracker].host}.`,
      },
    };
  }
  const { repositoryUrl, segments } = normalized;
  if (
    catalog.some(
      (project) =>
        repositoryKey(tracker, project.repositoryUrl) === repositoryKey(tracker, repositoryUrl),
    )
  ) {
    return { error: { field: "repository", message: "Этот репозиторий уже подключён к проекту." } };
  }

  // The prototype simulates repository access without sending the token to a tracker.
  if (segments.join("/").toLowerCase() === inaccessibleDemoRepository) {
    return {
      error: {
        field: "repository",
        message: "Нет доступа к репозиторию. Проверьте адрес и права токена интеграции.",
      },
    };
  }

  const example = [ready ? undefined : first, ...demoProducts].find(
    (project) => project?.repositoryUrl === repositoryUrl,
  );
  const product = {
    name,
    initials: name[0].toUpperCase(),
    color: "violet",
    summary: example?.summary,
    dependsOn: example?.dependsOn,
    repositoryUrl,
    repository: segments.join(" / "),
    tracker,
    issues: example?.issues ?? [
      {
        number: 1,
        title: "Проверить импорт задач",
        description:
          "Убедитесь, что задача появилась в рабочем пространстве. Откройте редактирование, чтобы назначить исполнителя или изменить состояние.",
        labels: ["todo"],
        assignees: [],
        updated: "Сегодня",
        updatedOn: demoToday,
        state: "open",
      },
    ],
  };

  const next = ready
    ? { ...workspace, projects: [...projects, product] }
    : { ...workspace, projects: [product, ...otherProjects], setupStep: 2, productDraft: null };
  return { workspace: next, product };
}
