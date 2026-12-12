import { useState } from "react";
import { Panel } from "../layout/Panel.jsx";
import { Switch } from "../action/index.js";
import { GitIcon } from "../layout/GitIcon.jsx";
import { TaskMenu } from "./TaskControls.jsx";
import { stalledDays, riskLabels, shortDate } from "../data/workspace.js";

import { Roadmap, roadmapTasks } from "./Roadmap.jsx";

function SprintRows({ issues, onOpenIssue, onAsk }) {
  return (
    <ul className="sprint-list">
      {issues.map((issue) => (
        <li key={`${issue.project}/${issue.number}`}>
          <TaskMenu projectName={issue.project} issue={issue} onAsk={onAsk}>
            <button
              type="button"
              className="sprint-row"
              aria-haspopup="dialog"
              onClick={(event) => onOpenIssue(issue.project, issue.number, event.currentTarget)}
            >
              <span>
                <strong className="git-reference">
                  <GitIcon state={issue.state} />
                  {issue.title}
                </strong>
                <span className="muted">
                  {issue.project} · #{issue.number}
                </span>
              </span>
              {(issue.note || issue.completedBy) && (
                <span className="sprint-person muted">
                  {issue.note ?? `Выполнил: ${issue.completedBy}`}
                </span>
              )}
              <span className="sprint-chevron" aria-hidden="true">
                ›
              </span>
            </button>
          </TaskMenu>
        </li>
      ))}
    </ul>
  );
}

export function Sprint({ projects, onOpenIssue, onAsk }) {
  const [technical, setTechnical] = useState(false);
  const tasks = roadmapTasks(projects);
  const completed = tasks.filter(
    ({ previousSprint, kind, state }) =>
      previousSprint && state === "closed" && (technical || kind !== "technical-completed"),
  );
  const rows = { onOpenIssue, onAsk };
  const stalled = tasks.filter(({ risks }) => risks.includes("stalled"));
  const overdue = tasks.filter(({ risks }) => risks.includes("overdue"));

  return (
    <>
      <Panel className="content-card roadmap-card">
        <div className="roadmap-heading">
          <h2>Роадмап</h2>
          <div className="roadmap-switch">
            <span data-active={!technical || undefined}>Бизнес</span>
            <Switch
              aria-label="Показывать задачи разработки"
              checked={technical}
              onCheckedChange={setTechnical}
            />
            <span data-active={technical || undefined}>Разработка</span>
          </div>
        </div>
        <div className="roadmap-risk-legend" aria-label="Цвета рисков">
          {Object.entries(riskLabels).map(([risk, label]) => (
            <span key={risk}>
              <i data-risk={risk} aria-hidden="true" />
              {label}
            </span>
          ))}
        </div>
        <Roadmap
          tasks={technical ? tasks : tasks.filter(({ kind }) => kind !== "technical")}
          {...rows}
        />
      </Panel>
      {technical && (
        <div className="sprint-risks">
          <Panel className="content-card sprint-card">
            <h2>
              Застрявшие <span className="role-tag">{stalled.length}</span>
            </h2>
            <p className="muted">Открытые задачи без обновлений {stalledDays} дней и дольше.</p>
            <SprintRows
              issues={stalled.map((issue) => ({
                ...issue,
                note: `Обновлено ${shortDate(issue.updatedOn)}`,
              }))}
              {...rows}
            />
            {!stalled.length && <p className="muted">Застрявших задач нет.</p>}
          </Panel>
          <Panel className="content-card sprint-card">
            <h2>
              Сгоревшие <span className="role-tag">{overdue.length}</span>
            </h2>
            <p className="muted">Открытые задачи с прошедшим дедлайном.</p>
            <SprintRows
              issues={overdue.map((issue) => ({
                ...issue,
                note: `Дедлайн ${shortDate(issue.deadline)}`,
              }))}
              {...rows}
            />
            {!overdue.length && <p className="muted">Просроченных задач нет.</p>}
          </Panel>
        </div>
      )}
      <Panel className="content-card sprint-card">
        <h2>Итоги прошлой недели</h2>
        <p className="muted sprint-period">30 ноября — 6 декабря</p>
        <h3>
          Завершённые задачи <span className="role-tag">{completed.length}</span>
        </h3>
        {completed.length ? (
          <SprintRows issues={completed} {...rows} />
        ) : (
          <p className="muted roadmap-empty">Завершённых задач за неделю нет.</p>
        )}
      </Panel>
    </>
  );
}
