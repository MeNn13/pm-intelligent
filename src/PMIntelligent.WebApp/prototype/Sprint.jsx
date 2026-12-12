import { Glass, Switch } from "glisse";
import { useState } from "react";
import { GitIcon } from "./GitIcon.jsx";
import { Avatar, TaskMenu } from "./TaskControls.jsx";
import { riskLabels, roadmapWeeks, shortDate, stalledDays, taskRisks } from "./workspace.js";

function roadmapRows(tasks) {
  const scheduled = tasks.filter(({ schedule }) => schedule);
  const byKey = new Map(scheduled.map((task) => [task.sourceKey, task]));
  const blockers = new Set(scheduled.map(({ schedule }) => schedule.blockedBy));

  return scheduled
    .filter(({ sourceKey }) => !blockers.has(sourceKey))
    .map((task) => {
      const chain = [task];
      let dependency = byKey.get(task.schedule.blockedBy);
      while (dependency && !chain.includes(dependency)) {
        chain.unshift(dependency);
        dependency = byKey.get(dependency.schedule.blockedBy);
      }
      return { task, chain };
    })
    .sort((a, b) => a.chain[0].schedule.week - b.chain[0].schedule.week);
}

function Roadmap({ tasks, onOpenIssue, onAsk }) {
  const rows = roadmapRows(tasks);
  const byProject = Map.groupBy(rows, ({ task }) => task.project);

  if (!rows.length)
    return <p className="muted roadmap-empty">В роадмапе пока нет запланированных задач.</p>;

  return (
    <section className="roadmap-scroll" aria-label="Сроки и зависимости задач">
      <div className="roadmap-board">
        <div className="roadmap-row roadmap-scale">
          <strong>Основная задача</strong>
          <ol className="roadmap-axis">
            {roadmapWeeks.map((week) => (
              <li key={week}>{week}</li>
            ))}
          </ol>
        </div>
        {[...byProject].map(([project, work]) => (
          <section className="roadmap-project" key={project} aria-label={project}>
            <h3>{project}</h3>
            {work.map(({ task, chain }) => (
              <div className="roadmap-row" key={task.sourceKey}>
                <TaskMenu projectName={task.project} issue={task} onAsk={onAsk}>
                  <button
                    className="roadmap-title"
                    type="button"
                    aria-haspopup="dialog"
                    onClick={(event) => onOpenIssue(task.project, task.number, event.currentTarget)}
                  >
                    <strong className="git-reference">
                      <GitIcon state={task.state} />
                      {task.title}
                    </strong>
                    <span className="muted">
                      #{task.number} ·{" "}
                      {chain.length > 1 ? `Этапов: ${chain.length}` : "Без зависимостей"}
                    </span>
                  </button>
                </TaskMenu>
                <ol className="roadmap-track" aria-label={`Этапы задачи ${task.title}`}>
                  {chain.map((step, index) => (
                    <li
                      key={step.sourceKey}
                      style={{ gridColumn: step.schedule.week + 1 }}
                      data-linked={index < chain.length - 1 || undefined}
                      data-follows={index > 0 || undefined}
                    >
                      <TaskMenu projectName={step.project} issue={step} onAsk={onAsk}>
                        <button
                          className={`roadmap-bar ${step.projectColor}`}
                          data-risk={step.risks.length ? step.risks.join(" ") : undefined}
                          type="button"
                          aria-haspopup="dialog"
                          aria-label={[
                            step.project,
                            step.title,
                            ...step.assignees,
                            ...step.risks.map((risk) => riskLabels[risk]),
                          ].join(" · ")}
                          title={[
                            step.title,
                            ...step.assignees,
                            ...step.risks.map((risk) => riskLabels[risk]),
                          ].join(" · ")}
                          onClick={(event) =>
                            onOpenIssue(step.project, step.number, event.currentTarget)
                          }
                        >
                          {step.assignees[0] && <Avatar name={step.assignees[0]} />}
                          <GitIcon state={step.state} />
                          <span className="roadmap-bar-text">
                            <span>{step.project}</span>
                            {step.risks.length > 0 && (
                              <small>
                                {step.risks
                                  .toReversed()
                                  .map((risk) => riskLabels[risk])
                                  .join(" · ")}
                              </small>
                            )}
                          </span>
                        </button>
                      </TaskMenu>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </section>
        ))}
      </div>
    </section>
  );
}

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
  const tasks = projects.flatMap(({ name, color, issues }) =>
    issues.map((issue) => ({
      ...issue,
      project: name,
      projectColor: color,
      risks: taskRisks(issue),
    })),
  );
  const completed = tasks.filter(
    ({ previousSprint, kind, state }) =>
      previousSprint && state === "closed" && (technical || kind !== "technical-completed"),
  );
  const rows = { onOpenIssue, onAsk };
  const stalled = tasks.filter(({ risks }) => risks.includes("stalled"));
  const overdue = tasks.filter(({ risks }) => risks.includes("overdue"));

  return (
    <>
      <Glass className="content-card roadmap-card">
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
      </Glass>
      {technical && (
        <div className="sprint-risks">
          <Glass className="content-card sprint-card">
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
          </Glass>
          <Glass className="content-card sprint-card">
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
          </Glass>
        </div>
      )}
      <Glass className="content-card sprint-card">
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
      </Glass>
    </>
  );
}
