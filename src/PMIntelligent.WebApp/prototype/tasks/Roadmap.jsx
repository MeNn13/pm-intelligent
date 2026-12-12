import { GitIcon } from "../layout/GitIcon.jsx";
import { Avatar, TaskMenu } from "./TaskControls.jsx";
import {
  developmentPeriod,
  roadmapStart,
  roadmapWeekMs,
  riskLabels,
  shortDate,
  taskRisks,
} from "../data/workspace.js";

export function roadmapTasks(projects) {
  return projects.flatMap(({ name, color, issues }) =>
    issues.map((issue) => ({
      ...issue,
      project: name,
      projectColor: color,
      risks: taskRisks(issue),
      period: developmentPeriod(issue.schedule),
    })),
  );
}

function roadmapRows(tasks, projectName) {
  const scheduled = tasks.filter(({ period }) => period);
  const byKey = new Map(scheduled.map((task) => [task.sourceKey, task]));
  const heads = scheduled.filter((task) => !projectName || task.project === projectName);
  const blockers = new Set(heads.map(({ schedule }) => schedule.blockedBy));

  return heads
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
    .sort((a, b) => a.chain[0].period.start.localeCompare(b.chain[0].period.start));
}

function weekIndex(date) {
  return Math.floor((Date.parse(date) - roadmapStart) / roadmapWeekMs);
}

export function Roadmap({ tasks, projectName, onOpenIssue, onAsk }) {
  const rows = roadmapRows(tasks, projectName);
  const byProject = Map.groupBy(rows, ({ task }) => task.project);

  if (!rows.length)
    return <p className="muted roadmap-empty">В роадмапе пока нет запланированных задач.</p>;

  let first = 0;
  let last = 4;
  for (const { chain } of rows) {
    for (const { period } of chain) {
      first = Math.min(first, weekIndex(period.start));
      last = Math.max(last, weekIndex(period.end));
    }
  }
  const stride = Math.ceil((last - first + 1) / 26);
  const columns = Math.ceil((last - first + 1) / stride);
  const column = (date) => 1 + Math.floor((weekIndex(date) - first) / stride);

  return (
    <section className="roadmap-scroll" aria-label="Сроки и зависимости задач">
      <div className="roadmap-board" style={{ "--roadmap-columns": columns }}>
        <div className="roadmap-row roadmap-scale">
          <strong>Основная задача</strong>
          <ol className="roadmap-axis">
            {Array.from({ length: columns }, (_, index) => {
              const start = roadmapStart + (first + index * stride) * roadmapWeekMs;
              const endWeek = Math.min(last, first + (index + 1) * stride - 1);
              const end = roadmapStart + (endWeek + 1) * roadmapWeekMs - 86400000;
              return (
                <li key={start}>
                  {shortDate(start)} — {shortDate(end)}
                </li>
              );
            })}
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
                      style={{
                        gridColumn: `${column(step.period.start)} / ${column(step.period.end) + 1}`,
                      }}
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
                            `${shortDate(step.period.start)} — ${shortDate(step.period.end)}`,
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
