import { useId, useState } from "react";
import { GitIcon } from "../layout/GitIcon.jsx";
import { Tags, Avatar } from "./TaskControls.jsx";
import { developmentPeriod, shortDate } from "../data/workspace.js";

export function IssueReadout({ issue }) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const description = issue.description || "У задачи пока нет описания.";
  const lines = description.split("\n");
  const long = description.length > 180 || lines.length > 3;
  const excerpt = lines.slice(0, 3).join("\n").slice(0, 180).trimEnd();
  const period = developmentPeriod(issue.schedule);
  return (
    <div className="detail-content">
      <h3>Описание</h3>
      <p id={id} className="description">
        {long && !expanded ? `${excerpt}…` : description}
      </p>
      {long && (
        <button
          type="button"
          className="issue-context-link issue-description-toggle"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Свернуть описание" : "Показать ещё"}
        </button>
      )}
      <dl className="properties">
        <div>
          <dt>Метки</dt>
          <dd className="tags">
            {issue.labels.length ? <Tags labels={issue.labels} /> : "Нет меток"}
          </dd>
        </div>
        {issue.gitLinks?.length > 0 && (
          <div>
            <dt>Связано в Git</dt>
            <dd className="tags">
              {issue.gitLinks.map(({ kind, label }) => (
                <span key={label} className="tag slate git-reference">
                  <GitIcon kind={kind} />
                  {label}
                </span>
              ))}
            </dd>
          </div>
        )}
        <div>
          <dt>Исполнители</dt>
          <dd>
            {issue.assignees.length
              ? issue.assignees.map((name) => (
                  <span key={name} className="person">
                    <Avatar name={name} />
                    {name}
                  </span>
                ))
              : "Не назначены"}
          </dd>
        </div>
        <div>
          <dt>Период разработки</dt>
          <dd>
            {period ? (
              <>
                <time dateTime={period.start} title={period.start}>
                  {shortDate(period.start)}
                </time>
                {" — "}
                <time dateTime={period.end} title={period.end}>
                  {shortDate(period.end)}
                </time>
              </>
            ) : (
              "Не запланирован"
            )}
          </dd>
        </div>
        <div>
          <dt>Дедлайн</dt>
          <dd>
            {issue.deadline ? (
              <time dateTime={issue.deadline} title={issue.deadline}>
                {shortDate(issue.deadline)}
              </time>
            ) : (
              "Не назначен"
            )}
          </dd>
        </div>
        <div>
          <dt>Обновлено</dt>
          <dd>{issue.updated}</dd>
        </div>
      </dl>
    </div>
  );
}
