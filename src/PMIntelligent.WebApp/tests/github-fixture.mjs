import { createServer } from "node:http";

const issue = {
  number: 7,
  title: "Подключить GitHub и прочитать issue",
  state: "open",
  body: "Сотрудник открывает существующую задачу.",
};
const issuesPath = "/repos/MeNn13/pm-intelligent/issues";

createServer((request, response) => {
  const { pathname } = new URL(request.url, "http://127.0.0.1:4174");
  if (pathname === "/") {
    response.end();
    return;
  }
  if (request.headers.authorization !== "Bearer fixture-read-token") {
    response.writeHead(401).end();
    return;
  }
  const data =
    pathname === issuesPath ? [issue] : pathname === `${issuesPath}/7` ? issue : undefined;
  if (!data) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(data));
}).listen(4174, "127.0.0.1");
