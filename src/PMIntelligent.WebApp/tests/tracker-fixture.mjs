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
const gitlabIssues = [
  "/api/v4/projects/pm%2Fplatform%2Fcloud/issues",
  "/tools/gitlab/api/v4/projects/pm%2Fplatform%2Fcompany/issues",
];
const gitlabFirst = { iid: 10, title: "Спланировать релиз", state: "opened" };
const gitlabSecond = { iid: 11, title: "Уточнить сроки", state: "opened" };
const gitlabClosed = {
  iid: 12,
  title: "Согласовать план",
  state: "closed",
  description: "План согласован.",
};

createServer(async (request, response) => {
  const { pathname, searchParams } = new URL(request.url, "http://127.0.0.1:4174");
  if (pathname === "/") {
    response.end();
    return;
  }
  const gitlab = gitlabIssues.find((path) => pathname === path || pathname.startsWith(`${path}/`));
  const canWrite = request.headers.authorization === "Bearer fixture-write-token";
  const authorized = gitlab
    ? request.headers["private-token"] === "fixture-read-token"
    : canWrite || request.headers.authorization === "Bearer fixture-read-token";
  if (!authorized) {
    response.writeHead(401).end();
    return;
  }
  let data;
  if (gitlab) {
    const iid = pathname.slice(gitlab.length + 1);
    if (iid) {
      data = iid === "12" ? gitlabClosed : undefined;
    } else if (searchParams.get("state") === "closed") {
      data = [gitlabClosed];
    } else if (searchParams.get("state") === "opened") {
      if (searchParams.get("page") === "1") {
        response.setHeader("X-Next-Page", "2");
        data = [gitlabFirst];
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
