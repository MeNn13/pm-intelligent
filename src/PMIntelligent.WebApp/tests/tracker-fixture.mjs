import { createServer } from "node:http";

const issue = {
  number: 7,
  title: "Подключить GitHub и прочитать issue",
  state: "open",
  body: "Сотрудник открывает существующую задачу.",
};
const githubIssues = "/repos/MeNn13/pm-intelligent/issues";
const editableIssue = {
  number: 8,
  title: "Уточнить релиз",
  state: "open",
  body: "Исходное описание.",
  labels: [{ name: "bug" }],
  assignees: [{ login: "alice" }],
};
const gitlabProjects = [
  "/api/v4/projects/pm%2Fplatform%2Fcloud",
  "/tools/gitlab/api/v4/projects/pm%2Fplatform%2Fcompany",
];
const gitlabFirst = { iid: 10, title: "Спланировать релиз", state: "opened" };
const gitlabSecond = { iid: 11, title: "Уточнить сроки", state: "opened" };
const gitlabClosed = {
  iid: 12,
  title: "Согласовать план",
  state: "closed",
  description: "План согласован.",
  labels: ["bug"],
  assignees: [{ id: 11, username: "alice" }],
};
const gitlabUsers = [
  { id: 11, username: "alice", state: "active" },
  { id: 22, username: "bob", state: "active" },
];
const gitlabEditable = new Map(gitlabProjects.map((project) => [project, { ...gitlabClosed }]));
const expiredTokens = new Set();

createServer(async (request, response) => {
  const { pathname, searchParams } = new URL(request.url, "http://127.0.0.1:4174");
  if (pathname === "/") {
    response.end();
    return;
  }
  const gitlab = gitlabProjects.find((path) => pathname.startsWith(`${path}/`));
  const token = gitlab
    ? request.headers["private-token"]
    : request.headers.authorization?.replace(/^Bearer /, "");
  const rotatableToken = /^fixture-rotation-[a-f0-9-]+$/.test(token ?? "");
  if (request.method === "POST" && pathname === "/fixture/expire-token" && rotatableToken) {
    expiredTokens.add(token);
    response.writeHead(204).end();
    return;
  }
  const canWriteGitlab = request.headers["private-token"] === "fixture-write-token";
  const canWrite = request.headers.authorization === "Bearer fixture-write-token";
  const authorized = gitlab
    ? canWriteGitlab || request.headers["private-token"] === "fixture-read-token"
    : canWrite || request.headers.authorization === "Bearer fixture-read-token";
  if (!authorized && !(rotatableToken && !expiredTokens.has(token))) {
    response.writeHead(401).end();
    return;
  }
  let data;
  if (gitlab) {
    const resource = pathname.slice(gitlab.length + 1);
    const current = gitlabEditable.get(gitlab);
    if (request.method === "PUT" && resource === "issues/12") {
      if (!canWriteGitlab) {
        response.writeHead(403).end();
        return;
      }
      let raw = "";
      for await (const chunk of request) raw += chunk;
      const { title, description, state_event, labels, assignee_ids } = JSON.parse(raw);
      if (title === "Отклонённый заголовок") {
        response.writeHead(422).end();
        return;
      }
      if (typeof title === "string") current.title = title.trim();
      if (typeof description === "string") current.description = description.trimEnd();
      if (state_event === "close") current.state = "closed";
      if (state_event === "reopen") current.state = "opened";
      if (typeof labels === "string") current.labels = labels ? labels.split(",") : [];
      if (Array.isArray(assignee_ids)) {
        current.assignees = assignee_ids.includes(0)
          ? []
          : gitlabUsers.filter(({ id }) => assignee_ids.includes(id));
      }
    }

    if (resource === "issues/12") {
      data = current;
    } else if (resource === "labels") {
      data = ["bug", "Bug"].map((name) => ({ name }));
    } else if (resource === "users") {
      data = gitlabUsers;
    } else if (resource === "issues") {
      if (searchParams.get("state") === "closed") {
        data = current.state === "closed" ? [current] : [];
      } else if (searchParams.get("page") === "1") {
        response.setHeader("X-Next-Page", "2");
        data = current.state === "opened" ? [gitlabFirst, current] : [gitlabFirst];
      } else {
        data = [gitlabSecond];
      }
    }
  } else {
    if (request.method === "PATCH" && pathname === `${githubIssues}/8`) {
      if (!canWrite) {
        response.writeHead(403).end();
        return;
      }
      let raw = "";
      for await (const chunk of request) raw += chunk;
      const { title, body, state, labels, assignees } = JSON.parse(raw);
      const ignoreMetadata = body === "Частично применённая правка.";
      if (typeof title === "string") editableIssue.title = title;
      if (typeof body === "string") editableIssue.body = body;
      if (state === "open" || state === "closed") editableIssue.state = state;
      if (!ignoreMetadata && Array.isArray(labels))
        editableIssue.labels = labels.map((name) => ({ name }));
      if (!ignoreMetadata && Array.isArray(assignees))
        editableIssue.assignees = assignees.map((login) => ({ login }));
    }
    data = {
      [githubIssues]: [issue, editableIssue].filter(
        (item) => item.state === (searchParams.get("state") ?? "open"),
      ),
      "/repos/MeNn13/pm-intelligent/labels": [
        { name: "bug" },
        { name: "enhancement" },
        { name: "review" },
      ],
      "/repos/MeNn13/pm-intelligent/assignees": [{ login: "alice" }, { login: "bob" }],
      [`${githubIssues}/7`]: issue,
      [`${githubIssues}/8`]: editableIssue,
    }[pathname];
  }
  if (!data) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(data));
}).listen(4174, "127.0.0.1");
