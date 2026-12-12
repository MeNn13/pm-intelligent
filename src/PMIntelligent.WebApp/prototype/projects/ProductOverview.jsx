import { useLayoutEffect, useRef } from "react";
import { productGit } from "../data/productGit.js";
import { demoToday, shortDate } from "../data/workspace.js";
import { GitIcon } from "../layout/GitIcon.jsx";
import { Panel } from "../layout/Panel.jsx";
import { Roadmap, roadmapTasks } from "../tasks/Roadmap.jsx";
import { ProductSummary } from "./ProductSummary.jsx";
import "./productOverview.css";

const monthFormat = new Intl.DateTimeFormat("ru", { month: "short", timeZone: "UTC" });
const today = new Date(demoToday);

function activityWeeks(daily) {
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7) - 52 * 7);
  const counts = new Map(daily);
  return Array.from({ length: 53 }, (_, weekIndex) => {
    const days = Array.from({ length: 7 }, (_, dayIndex) => {
      const date = new Date(start);
      date.setUTCDate(date.getUTCDate() + weekIndex * 7 + dayIndex);
      if (date > today) return null;
      const key = date.toISOString().slice(0, 10);
      return {
        key,
        count: counts.get(key) ?? 0,
        month: date.getUTCDate() === 1 ? monthFormat.format(date) : "",
      };
    });
    return { key: days[0].key, days, month: days.find((day) => day?.month)?.month };
  });
}

function ActivityCalendar({ daily }) {
  const scroll = useRef(null);
  useLayoutEffect(() => {
    if (scroll.current) scroll.current.scrollLeft = scroll.current.scrollWidth;
  }, [daily]);
  const weeks = activityWeeks(daily);
  const total = daily.reduce((count, [, events]) => count + events, 0);

  return (
    <figure className="git-activity">
      <figcaption className="muted">{total} событий за последние 53 недели</figcaption>
      <section
        className="git-activity-scroll"
        ref={scroll}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Let keyboard users scroll the calendar.
        tabIndex={0}
        aria-label="Календарь активности по неделям"
      >
        <div className="git-activity-grid" aria-hidden="true">
          {weeks.map(({ key, days, month }) => (
            <div className="git-activity-week" key={key}>
              <span className="git-activity-month">{month}</span>
              {days.map((day, index) =>
                day ? (
                  <span
                    className="git-activity-day"
                    key={day.key}
                    data-level={Math.min(4, Math.ceil(day.count / 2))}
                    title={`${day.key} · ${day.count} событий`}
                  />
                ) : (
                  <span key={index} />
                ),
              )}
            </div>
          ))}
        </div>
      </section>
      <div className="git-activity-legend muted" aria-hidden="true">
        Меньше{" "}
        {Array.from({ length: 5 }, (_, level) => (
          <span className="git-activity-day" data-level={level} key={level} />
        ))}{" "}
        Больше
      </div>
    </figure>
  );
}

export function ProductOverview({
  product,
  readableProjects,
  onOpenIssue,
  onAsk,
  canReadTasks,
  onSaveSummary,
}) {
  return (
    <div className="product-overview">
      {canReadTasks && <ProductGitOverview product={product} />}
      <ProductSummary key={product.repositoryUrl} product={product} onSave={onSaveSummary} />
      {canReadTasks && (
        <Panel className="content-card roadmap-card">
          <h2>Роадмап</h2>
          <Roadmap
            tasks={roadmapTasks(readableProjects)}
            projectName={product.name}
            onOpenIssue={onOpenIssue}
            onAsk={onAsk}
          />
        </Panel>
      )}
    </div>
  );
}

function ProductGitOverview({ product }) {
  const { daily, reviews, releases } = productGit(product.repositoryUrl);
  const reviewsLabel = product.tracker === "GitLab" ? "Merge requests" : "Pull requests";
  const rangeStart = new Date(today);
  rangeStart.setUTCDate(today.getUTCDate() - 29);
  const recentReleases = releases
    .filter(({ date }) => new Date(date) >= rangeStart && new Date(date) <= today)
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="product-git-details">
      <Panel className="content-card product-activity-card">
        <h2>Активность в Git</h2>
        {daily.length ? (
          <ActivityCalendar daily={daily} />
        ) : (
          <p className="muted">Данных об активности пока нет.</p>
        )}
      </Panel>
      <Panel className="content-card">
        <h2>{reviewsLabel}</h2>
        {reviews.length ? (
          <ul className="product-git-list">
            {reviews.map(({ number, title, date, state }) => (
              <li
                key={number}
                tabIndex={-1}
                data-search-target={`${product.repositoryUrl}:${product.tracker === "GitLab" ? "MR !" : "PR #"}${number}`}
              >
                <span className="git-reference">
                  <GitIcon kind="merge-request" /> {product.tracker === "GitLab" ? "!" : "#"}
                  {number} · {title}
                </span>
                <small className="muted">
                  {state === "merged" ? "Влито" : "Открыто"} · {shortDate(date)}
                </small>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Запросов на слияние пока нет.</p>
        )}
      </Panel>
      <Panel className="content-card">
        <h2>Релизы за 30 дней</h2>
        {recentReleases.length ? (
          <ul className="product-git-list">
            {recentReleases.map(({ tag, title, date }) => (
              <li key={tag} tabIndex={-1} data-search-target={`${product.repositoryUrl}:${tag}`}>
                <span className="git-reference">
                  <GitIcon kind="tag" /> {tag} · {title}
                </span>
                <time className="muted" dateTime={date}>
                  {shortDate(date)}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">За последние 30 дней релизов нет.</p>
        )}
      </Panel>
    </div>
  );
}
