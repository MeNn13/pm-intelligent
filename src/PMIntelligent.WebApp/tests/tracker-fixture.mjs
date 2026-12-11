import { createServer } from "node:http";

const issue = {
  number: 7,
  title: "Подключить GitHub и прочитать issue",
  state: "open",
  body: "Сотрудник открывает существующую задачу.",
};
const githubIssues = "/repos/MeNn13/pm-intelligent/issues";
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

createServer((request, response) => {
  const { pathname, searchParams } = new URL(request.url, "http://127.0.0.1:4174");
  if (pathname === "/") {
    response.end();
    return;
  }
  const gitlab = gitlabIssues.find((path) => pathname === path || pathname.startsWith(`${path}/`));
  const authorized = gitlab
    ? request.headers["private-token"] === "fixture-read-token"
    : request.headers.authorization === "Bearer fixture-read-token";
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
    data =
      pathname === githubIssues ? [issue] : pathname === `${githubIssues}/7` ? issue : undefined;
  }
  if (!data) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(data));
}).listen(4174, "127.0.0.1");
