export const demoAccounts = [
  { id: "anna", name: "Анна Морозова", email: "anna@example.com" },
  { id: "ilya", name: "Илья Соколов", email: "ilya@example.com" },
  { id: "maria", name: "Мария Ким", email: "maria@example.com" },
  { id: "denis", name: "Денис Волков", email: "denis@example.com" },
  { id: "elena", name: "Елена Орлова", email: "elena@example.com", active: false },
];

export const roadmapWeekMs = 7 * 86400000;
export const roadmapStart = Date.parse("2026-12-07");

export function developmentPeriod(schedule) {
  if (!schedule) return null;
  if (Object.hasOwn(schedule, "start")) {
    return schedule.start && schedule.end ? { start: schedule.start, end: schedule.end } : null;
  }
  if (!Number.isInteger(schedule.week)) return null;
  const start = roadmapStart + schedule.week * roadmapWeekMs;
  const end = start + 6 * 86400000;
  return {
    start: new Date(start).toISOString().slice(0, 10),
    end: new Date(end).toISOString().slice(0, 10),
  };
}
export const demoToday = "2026-12-12";
export const stalledDays = 7;
const cutoff = new Date(demoToday);
cutoff.setUTCDate(cutoff.getUTCDate() - stalledDays);
const staleDate = cutoff.toISOString().slice(0, 10);

export const riskLabels = { stalled: "Застряла", overdue: "Сгорела" };

export function taskRisks({ state, updatedOn, deadline }) {
  if (state !== "open") return [];
  return [
    ...(updatedOn && updatedOn <= staleDate ? ["stalled"] : []),
    ...(deadline && deadline < demoToday ? ["overdue"] : []),
  ];
}

const roadmapPlan = {
  "ReportGateway#184": { week: 0 },
  "ReportGateway#179": { week: 1 },
  "ReportGateway#181": { week: 0 },
  "Gain#92": { week: 1, blockedBy: "ReportGateway#184" },
  "Unirate#413": { week: 2, blockedBy: "Gain#92" },
  "Gain#96": { week: 2 },
  "Unirate#416": { week: 3, blockedBy: "Gain#96" },
  "ReportGateway#188": { week: 2 },
  "ReportGateway#190": { week: 3 },
  "ReportGateway#192": { week: 1 },
  "Gain#89": { week: 0 },
  "Gain#98": { week: 3 },
  "Gain#99": { week: 4 },
  "Unirate#419": { week: 4 },
  "Unirate#421": { week: 4 },
  "Unirate#409": { week: 0 },
  "Unirate#423": { week: 0 },
};

const activity = {
  "ReportGateway#179": { updatedOn: "2026-12-03", deadline: "2026-12-16" },
  "ReportGateway#181": { updatedOn: "2026-12-10", deadline: "2026-12-11" },
  "Gain#89": { updatedOn: "2026-12-02", deadline: "2026-12-10" },
  "Unirate#409": { updatedOn: "2026-12-09", deadline: "2026-12-11" },
  "ReportGateway#192": { updatedOn: "2026-12-03", deadline: "2026-12-20" },
  "Unirate#423": { updatedOn: "2026-12-10", deadline: "2026-12-11" },
};

const gitLinks = {
  "ReportGateway#184": [
    { kind: "merge-request", label: "Pull request #237" },
    { kind: "branch", label: "feature/fssp-report" },
  ],
  "Gain#92": [
    { kind: "merge-request", label: "Merge request !48" },
    { kind: "commit", label: "a7d39f2" },
  ],
};

export const products = [
  {
    name: "ReportGateway",
    tracker: "GitHub",
    repository: "reporting / report-gateway",
    initials: "RG",
    color: "slate",
    summary: "Подключает бюро и ФССП, формирует и выдаёт отчёты для продуктов.",
    issues: [
      [
        184,
        "Получать сведения ФССП для КПФЛ",
        "InProgres",
        "Илья Соколов",
        "Подключить получение исполнительных производств и передать результаты в Gain. Проверить выдачу для физлиц с открытыми и завершёнными производствами.",
        "milestone",
      ],
      [
        181,
        "Добавить адаптер ответа ФССП",
        "totest",
        "Денис Волков",
        "Преобразовать ответы источника в единую схему ReportGateway и добавить контрактные тесты.",
        "technical",
      ],
      [
        179,
        "Обработать таймаут источника ФССП",
        "todo",
        "Денис Волков",
        "Передавать состояние недоступности источника в Gain. Покрыть повторные запросы тестами.",
        "technical",
      ],
      [
        164,
        "Согласовать состав данных ФССП",
        "done",
        "Мария Ким",
        "Согласованы состав полей, статусы производств и требования к дате обновления.",
        "completed",
      ],
      [
        161,
        "Добавить тестовые ответы бюро",
        "done",
        "Денис Волков",
        "Примеры ответов добавлены для контрактных тестов ReportGateway.",
        "technical-completed",
      ],
      [
        188,
        "Рефакторинг очереди отчётов",
        "backlog",
        "Денис Волков",
        "Разделить обработку очереди и формирование отчёта, чтобы их можно было обновлять отдельно.",
        "technical",
      ],
      [
        190,
        "Добавить выгрузку справки бюро в PDF",
        "todo",
        "Анна Морозова",
        "Выдать отдельный PDF со сведениями бюро и датой запроса.",
        "milestone",
      ],
      [
        192,
        "Проверить выгрузку справки бюро",
        "testing",
        "Анна Морозова",
        "Проверить PDF-выгрузку справки на контрольных отчётах бюро.",
        "milestone",
      ],
    ],
  },
  {
    name: "Gain",
    dependsOn: ["https://github.com/reporting/report-gateway"],
    tracker: "GitLab",
    repository: "products / gain",
    initials: "G",
    color: "violet",
    summary: "Собирает КПФЛ и другие продукты, включая КР ЮЛ, из данных ReportGateway.",
    issues: [
      [
        92,
        "Включить сведения ФССП в КПФЛ",
        "InProgres",
        "Анна Морозова",
        "После готовности ReportGateway собрать раздел ФССП в КПФЛ и передать его по контракту в Unirate.",
        "milestone",
      ],
      [
        89,
        "Добавить маппинг производств в схему КПФЛ",
        "testing",
        "Денис Волков",
        "Сопоставить тип, сумму и состояние производства со схемой КПФЛ. Обработать пропущенные значения.",
        "technical",
      ],
      [
        85,
        "Проверить сборку базового КПФЛ",
        "done",
        "Илья Соколов",
        "Проверена выдача базового профиля перед подключением нового источника.",
        "completed",
      ],
      [
        96,
        "Добавить ИНН в данные КПФЛ",
        "todo",
        "Анна Морозова",
        "Передать ИНН из профиля физлица в контракт выдачи для Unirate.",
        "milestone",
      ],
      [
        98,
        "Обновить правила сборки КР ЮЛ",
        "torelise",
        "Илья Соколов",
        "Применить новые правила формирования раздела о компании.",
        "milestone",
      ],
      [
        99,
        "Убрать устаревшие поля контракта",
        "backlog",
        "Денис Волков",
        "Удалить поля, которые больше не читают потребители Gain.",
        "technical",
      ],
    ],
  },
  {
    name: "Unirate",
    dependsOn: ["https://gitlab.com/products/gain"],
    tracker: "GitHub",
    repository: "products / unirate",
    initials: "U",
    color: "mint",
    summary: "Сервис проверки контрагентов, где доступны продукты и их отчёты.",
    issues: [
      [
        413,
        "Показать раздел ФССП в отчёте КПФЛ",
        "backlog",
        "Мария Ким",
        "После поставки из Gain показать исполнительные производства в отчёте. Пользователь должен видеть дату актуальности сведений.",
        "milestone",
      ],
      [
        409,
        "Добавить состояния загрузки и недоступности ФССП",
        "testing",
        "Денис Волков",
        "Обработать ответы без производств и временную недоступность источника в интерфейсе отчёта.",
        "technical",
      ],
      [
        402,
        "Согласовать макет отчёта с разделом ФССП",
        "done",
        "Анна Морозова",
        "Согласовано расположение раздела ФССП и показ статусов производств в отчёте КПФЛ.",
        "completed",
      ],
      [
        416,
        "Показать ИНН в КПФЛ",
        "todo",
        "Мария Ким",
        "Добавить ИНН в шапку отчёта с кредитным профилем физлица.",
        "milestone",
      ],
      [
        419,
        "Добавить сравнение отчётов",
        "backlog",
        "Илья Соколов",
        "Показывать два отчёта по одному контрагенту рядом.",
        "milestone",
      ],
      [
        421,
        "Ускорить загрузку списка отчётов",
        "totest",
        "Денис Волков",
        "Загружать историю частями при прокрутке.",
        "technical",
      ],
      [
        423,
        "Выгрузить архив отчётов контрагента",
        "InProgres",
        "Мария Ким",
        "Собрать архив ранее сформированных отчётов в карточке контрагента.",
        "milestone",
      ],
    ],
  },
].map((project) => ({
  ...project,
  repositoryUrl: `https://${project.tracker.toLowerCase()}.com/${project.repository.replaceAll(" ", "")}`,
  issues: project.issues.map(([number, title, label, assignee, description, kind]) => {
    const completed = kind.endsWith("completed");
    const sourceKey = `${project.name}#${number}`;
    const dates = activity[sourceKey];
    return {
      number,
      title,
      labels: [label],
      assignees: [assignee],
      updated: dates ? shortDate(dates.updatedOn) : completed ? "6 дек" : "Сегодня",
      updatedOn: dates?.updatedOn ?? (completed ? "2026-12-06" : demoToday),
      deadline: dates?.deadline,
      description,
      state: completed ? "closed" : "open",
      kind,
      previousSprint: completed,
      completedBy: completed ? assignee : undefined,
      sourceKey,
      schedule: roadmapPlan[sourceKey],
      gitLinks: gitLinks[sourceKey],
      business: project.name === "Unirate" && [413, 416, 419, 423].includes(number),
    };
  }),
}));

export const gitServices = {
  GitHub: { host: "github.com", account: "reporting" },
  GitLab: { host: "gitlab.com", account: "products" },
};

export const statuses = { open: "Открыта", closed: "Закрыта" };
export const labels = [
  "backlog",
  "todo",
  "InProgres",
  "review",
  "totest",
  "testing",
  "torelise",
  "done",
];
export const labelNames = {
  InProgres: "InProgress",
  backlog: "Backlog",
  todo: "ToDo",
  review: "Review",
  totest: "ToTest",
  testing: "Testing",
  torelise: "ToRelease",
  done: "Done",
};
export const assignees = demoAccounts.map(({ name }) => name);
export const colors = {
  InProgres: "violet",
  backlog: "slate",
  todo: "slate",
  review: "violet",
  totest: "rose",
  testing: "violet",
  torelise: "mint",
  done: "mint",
};

export function shortDate(value) {
  return new Date(value).toLocaleDateString("ru", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function refreshProject(project) {
  const fixture = products.find(({ repositoryUrl }) => repositoryUrl === project.repositoryUrl);
  const deleted = new Set(project.deletedIssueNumbers);
  const storedIssues = project.issues.filter(({ number }) => !deleted.has(number));
  const existing = new Set(storedIssues.map(({ number }) => number));
  const issues = storedIssues.map((issue) => {
    const seed = fixture?.issues.find(({ number }) => number === issue.number);
    const label =
      issue.labels.find((value) => labels.includes(value)) ??
      seed?.labels[0] ??
      (issue.state === "closed" ? "done" : "todo");
    return {
      ...seed,
      ...issue,
      labels: [label],
      updated: !issue.updatedOn && seed?.deadline ? seed.updated : issue.updated,
    };
  });
  return {
    ...project,
    dependsOn: project.dependsOn ?? fixture?.dependsOn,
    issues: [
      ...issues,
      ...(fixture?.issues.filter(({ number }) => !existing.has(number) && !deleted.has(number)) ??
        []),
    ],
  };
}
