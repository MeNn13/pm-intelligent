import { ContextMenu } from "../action/index.js";
import { statuses } from "../data/workspace.js";

export function BusinessBadge({ issue, eligible }) {
  if (!eligible) return null;
  return (
    <span className={`tag ${issue.business ? "violet" : "slate"}`}>
      {issue.business ? "Для бизнеса" : "Не для бизнеса"}
    </span>
  );
}

export function IssueStatus({ state, onChange, onDelete }) {
  const className = `issue-status ${state}`;
  if (!onChange) return <span className={className}>{statuses[state]}</span>;

  const next = state === "closed" ? "open" : "closed";
  const action = next === "closed" ? "Закрыть задачу" : "Открыть задачу";
  return (
    <ContextMenu
      aria-label="Действия со статусом"
      items={[
        { label: action, onSelect: () => onChange(next) },
        ...(onDelete
          ? ["separator", { label: "Удалить задачу", destructive: true, onSelect: onDelete }]
          : []),
      ]}
    >
      <button
        className={className}
        type="button"
        aria-haspopup="menu"
        title="Действия со статусом"
        onClick={({ currentTarget }) => {
          const { left, bottom } = currentTarget.getBoundingClientRect();
          currentTarget.dispatchEvent(
            new MouseEvent("contextmenu", {
              bubbles: true,
              cancelable: true,
              clientX: left,
              clientY: bottom,
            }),
          );
        }}
      >
        {statuses[state]}
      </button>
    </ContextMenu>
  );
}
