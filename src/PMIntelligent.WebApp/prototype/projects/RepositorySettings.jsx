import { Panel } from "../layout/Panel.jsx";
import { Combobox } from "../action/index.js";
import { GitIcon, GitProviderIcon } from "../layout/GitIcon.jsx";

function Connection({ project, integration }) {
  return (
    <>
      <h2>Подключение</h2>
      <dl className="properties connection-properties">
        <div>
          <dt>Сервис</dt>
          <dd className="git-reference">
            <GitProviderIcon provider={project.tracker} />
            {project.tracker}
          </dd>
        </div>
        <div>
          <dt className="git-reference">
            <GitIcon kind="repository" />
            Репозиторий
          </dt>
          <dd>
            <a href={project.repositoryUrl} target="_blank" rel="noreferrer">
              {project.repositoryUrl}
            </a>
          </dd>
        </div>
        <div>
          <dt>Аккаунт интеграции</dt>
          <dd>{integration?.account ?? "Не подключён"}</dd>
        </div>
        <div>
          <dt>Статус</dt>
          <dd>
            <span className="issue-status">
              {integration ? "Подключён" : "Ожидает подключения"}
            </span>
          </dd>
        </div>
        <div>
          <dt>Проверено</dt>
          <dd>{integration?.checked ?? "—"}</dd>
        </div>
        <div>
          <dt className="git-reference">
            <GitIcon />
            Задач в проекте
          </dt>
          <dd>{project.issues.length}</dd>
        </div>
      </dl>
      <p className="muted connection-note">
        Репозиторий использует токен интеграции {project.tracker}.
      </p>
    </>
  );
}

export function RepositorySettings({ projects, project, integration, onSelect }) {
  return (
    <Panel className="content-card settings-card">
      <div className="settings-controls">
        <Combobox
          aria-label="Проект"
          className="project-combobox"
          empty="Проекты не найдены"
          value={project.name}
          onValueChange={(name) => {
            if (projects.some((entry) => entry.name === name)) onSelect(name);
          }}
          items={projects.map(({ name }) => ({ value: name, label: name }))}
        />
      </div>
      <Connection project={project} integration={integration} />
    </Panel>
  );
}
