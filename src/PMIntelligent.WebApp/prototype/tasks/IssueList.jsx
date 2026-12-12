import { Panel } from "../layout/Panel.jsx";
import { Combobox, SearchField, TabBar } from "../action/index.js";
import { GitIcon } from "../layout/GitIcon.jsx";
import { Kanban } from "./Kanban.jsx";
import { Tags, Avatar, TaskMenu } from "./TaskControls.jsx";
import { statuses, labelNames } from "../data/workspace.js";

export function IssueList({
  projects,
  showTitle,
  allProjects,
  filter,
  setFilter,
  search,
  setSearch,
  projectFilter,
  setProjectFilter,
  assigneeFilter,
  setAssigneeFilter,
  selected,
  onSelect,
  searchRef,
  mode,
  onModeChange,
  onAsk,
  canMoveTask,
  kanbanLayout,
  onKanbanLayoutChange,
}) {
  const assignees = [
    ...new Set(projects.flatMap((product) => product.issues.flatMap((issue) => issue.assignees))),
  ].sort((a, b) => a.localeCompare(b, "ru"));
  const entries = projects
    .filter((product) => !projectFilter || product.name === projectFilter)
    .flatMap((product) => product.issues.map((issue) => ({ product, issue })))
    .filter(
      ({ issue }) =>
        !assigneeFilter ||
        (assigneeFilter === "unassigned"
          ? !issue.assignees.length
          : issue.assignees.includes(assigneeFilter)),
    );
  const counts = {
    all: entries.length,
    open: entries.filter(({ issue }) => issue.state === "open").length,
    closed: entries.filter(({ issue }) => issue.state === "closed").length,
  };
  const query = search.trim().toLocaleLowerCase("ru");
  const matching = entries.filter(({ issue }) => {
    const text = `#${issue.number} ${issue.title} ${issue.labels.map((label) => labelNames[label] ?? label).join(" ")} ${issue.assignees.join(" ")}`;
    return (
      (filter === "all" || issue.state === filter) && text.toLocaleLowerCase("ru").includes(query)
    );
  });
  return (
    <section aria-label="Задачи">
      {showTitle && <h2 className="product-tasks-title">Задачи</h2>}
      <Panel className="list-pane">
        <div className="filters">
          <TabBar
            aria-label="Состояние задач"
            className="issue-filters"
            value={filter}
            onValueChange={setFilter}
            items={[
              ["all", "Все"],
              ["open", "Открытые"],
              ["closed", "Закрытые"],
            ].map(([value, name]) => ({
              value,
              label: (
                <span className="segment-label">
                  {name}
                  <small>{counts[value]}</small>
                </span>
              ),
            }))}
          />
          {allProjects && (
            <Combobox
              aria-label="Фильтр по проекту"
              className="issue-project-filter"
              readOnly
              value={projectFilter}
              onValueChange={(value) => setProjectFilter(value ?? "")}
              items={[
                { value: "", label: "Все проекты" },
                ...projects.map(({ name }) => ({ value: name })),
              ]}
            />
          )}
          <Combobox
            aria-label="Фильтр по исполнителю"
            className="issue-project-filter"
            readOnly
            value={assigneeFilter}
            onValueChange={(value) => setAssigneeFilter(value ?? "")}
            items={[
              { value: "", label: "Все исполнители" },
              { value: "unassigned", label: "Без исполнителя" },
              ...assignees.map((value) => ({ value })),
            ]}
          />
          <SearchField
            ref={searchRef}
            className="issue-search"
            aria-label="Поиск задач"
            placeholder="Найти задачу…"
            value={search}
            onValueChange={setSearch}
          />
          <TabBar
            aria-label="Режим просмотра задач"
            className="issue-layout"
            value={mode}
            onValueChange={onModeChange}
            items={[
              { value: "list", label: "Список" },
              { value: "board", label: "Канбан" },
            ]}
          />
        </div>
        {mode === "board" && (
          <Kanban
            entries={matching}
            filter={filter}
            onOpen={onSelect}
            onAsk={onAsk}
            canMoveTask={canMoveTask}
            layout={kanbanLayout}
            onLayoutChange={onKanbanLayoutChange}
          />
        )}
        {mode === "list" &&
          (matching.length ? (
            <ul className="task-list">
              {matching.map(({ product, issue }) => (
                <li key={`${product.name}/${issue.number}`}>
                  <TaskMenu projectName={product.name} issue={issue} onAsk={onAsk}>
                    <button
                      type="button"
                      className="task-row"
                      data-issue={issue.number}
                      aria-pressed={
                        issue.number === selected?.issueNumber &&
                        product.name === selected?.projectName
                      }
                      onClick={(event) => onSelect(product.name, issue.number, event.currentTarget)}
                    >
                      <GitIcon className={`state-icon ${issue.state}`} state={issue.state} />
                      <span className="sr-only">{statuses[issue.state]}</span>
                      <span className="task-body">
                        <strong>{issue.title}</strong>
                        <span className="task-meta">
                          #{issue.number}
                          {allProjects && <span>{product.name}</span>}
                          <Tags labels={issue.labels} />
                        </span>
                      </span>
                      <span className="task-end">
                        {issue.assignees[0] && (
                          <>
                            <Avatar name={issue.assignees[0]} />
                            <span className="sr-only">{issue.assignees.join(", ")}</span>
                          </>
                        )}
                        <span className="updated">{issue.updated}</span>
                      </span>
                    </button>
                  </TaskMenu>
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty">
              <strong>
                {entries.length || allProjects ? "Задач не найдено" : "У проекта пока нет задач"}
              </strong>
              {entries.length > 0 && <p>Попробуйте другой запрос или выберите другое состояние.</p>}
            </div>
          ))}
      </Panel>
    </section>
  );
}
