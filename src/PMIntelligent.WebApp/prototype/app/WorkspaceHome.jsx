import { Button } from "../action/index.js";
import { Icon } from "../layout/Icon.jsx";
import { Panel } from "../layout/Panel.jsx";

export function WorkspaceHome({
  account,
  products,
  taskProducts,
  canUseAssistant,
  onNavigate,
  onOpenIssue,
}) {
  const tasks = taskProducts.flatMap((product) =>
    product.issues
      .filter(({ state, assignees }) => state === "open" && assignees.includes(account.name))
      .map((issue) => ({ product, issue })),
  );
  const links = [
    {
      view: "projects",
      title: "Проекты",
      icon: "projects",
      detail: `Доступно: ${products.length}`,
    },
    ...(taskProducts.length
      ? [
          { view: "allIssues", title: "Задачи", icon: "allIssues" },
          { view: "sprint", title: "Спринт", icon: "sprint" },
        ]
      : []),
    ...(canUseAssistant ? [{ view: "assistant", title: "ИИ-менеджер", icon: "chat" }] : []),
  ];

  return (
    <div className="workspace-home">
      <nav className="home-links" aria-label="Быстрые переходы">
        {links.map(({ view, title, icon, detail }) => (
          <Button key={view} icon={<Icon name={icon} />} onClick={() => onNavigate(view)}>
            <span>
              {title}
              {detail && <small className="muted">{detail}</small>}
            </span>
          </Button>
        ))}
      </nav>
      {taskProducts.length > 0 && (
        <Panel className="content-card home-task-card">
          <h2>Мои открытые задачи</h2>
          {tasks.length ? (
            <ul>
              {tasks.map(({ product, issue }) => (
                <li key={`${product.repositoryUrl}/${issue.number}`}>
                  <Button
                    onClick={(event) =>
                      onOpenIssue(product.name, issue.number, event.currentTarget)
                    }
                  >
                    <span>
                      {issue.title}
                      <small className="muted">
                        {product.name} · #{issue.number}
                      </small>
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">У вас нет открытых задач.</p>
          )}
        </Panel>
      )}
    </div>
  );
}
