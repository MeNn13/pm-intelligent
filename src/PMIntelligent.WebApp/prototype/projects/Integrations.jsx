import { useState } from "react";
import { Panel } from "../layout/Panel.jsx";
import { Button, Input } from "../action/index.js";
import { GitProviderIcon } from "../layout/GitIcon.jsx";
import { gitServices } from "../data/workspace.js";

export function Integrations({ connections, projects, onConnect }) {
  const [configuring, setConfiguring] = useState(null);
  const connection = connections[configuring];

  function connect(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onConnect(configuring, {
      account: form.get("account").trim(),
      checked: "Только что",
    });
    setConfiguring(null);
  }

  return (
    <>
      <p className="integration-intro muted">
        Подключите аккаунт GitHub или GitLab, чтобы импортировать задачи из его репозиториев.
        Проекты одного сервиса используют это подключение.
      </p>
      <div className="project-cards integrations-grid">
        {Object.keys(gitServices).map((service) => {
          const current = connections[service];
          const repositories = projects.filter(({ tracker }) => tracker === service);
          return (
            <Panel key={service} className="content-card settings-card">
              <div className="project-card-top">
                <h2 className="git-reference">
                  <GitProviderIcon provider={service} />
                  {service}
                </h2>
                <span className={current ? "issue-status" : "role-tag"}>
                  {current ? "Подключён" : "Ожидает подключения"}
                </span>
              </div>
              {current && (
                <dl className="properties connection-properties">
                  <div>
                    <dt>Аккаунт</dt>
                    <dd>{current.account}</dd>
                  </div>
                  <div>
                    <dt>Токен</dt>
                    <dd>Настроен</dd>
                  </div>
                  <div>
                    <dt>Проверено</dt>
                    <dd>{current.checked}</dd>
                  </div>
                  <div>
                    <dt>Проекты</dt>
                    <dd>{repositories.map(({ name }) => name).join(", ") || "Пока нет"}</dd>
                  </div>
                </dl>
              )}
              {configuring === service ? (
                <form className="workspace-form" onSubmit={connect}>
                  <label className="field" htmlFor="git-account">
                    Аккаунт или организация
                    <Input
                      id="git-account"
                      name="account"
                      required
                      pattern={".*\\S.*"}
                      defaultValue={connection?.account}
                    />
                  </label>
                  <label className="field" htmlFor="new-token">
                    {current ? "Новый персональный токен" : "Персональный токен"}
                    <Input
                      id="new-token"
                      type="password"
                      autoComplete="off"
                      required
                      pattern={".*\\S.*"}
                      placeholder={`Введите токен ${service}`}
                    />
                  </label>
                  <p className="muted">Для демонстрации подойдёт вымышленный токен.</p>
                  <div className="actions">
                    <Button size="sm" type="submit" variant="filled">
                      {current ? "Заменить токен" : "Подключить"}
                    </Button>
                    <Button size="sm" onClick={() => setConfiguring(null)}>
                      Отмена
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="actions">
                  <Button
                    size="sm"
                    variant={current ? "glass" : "filled"}
                    onClick={() => setConfiguring(service)}
                  >
                    {current ? `Обновить токен ${service}` : `Подключить ${service}`}
                  </Button>
                </div>
              )}
            </Panel>
          );
        })}
      </div>
    </>
  );
}
