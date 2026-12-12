import { Button, Toolbar } from "../action/index.js";
import { Icon } from "./Icon.jsx";
import { GitProviderIcon } from "./GitIcon.jsx";
import { WorkspaceSearch } from "./WorkspaceSearch.jsx";

export function Header({
  themeControl,
  chatTriggerRef,
  title,
  titleRef,
  product,
  onCreate,
  onBack,
  onForward,
  repositoryUrl,
  searchTriggerRef,
  searchEntries,
  onSearchResult,
}) {
  return (
    <header className="workspace-toolbar">
      <Toolbar
        aria-label="Рабочее пространство"
        items={[
          [
            { label: "Назад", icon: <Icon name="back" />, onSelect: onBack, disabled: !onBack },
            {
              label: "Вперёд",
              icon: <Icon name="forward" />,
              onSelect: onForward,
              disabled: !onForward,
            },
          ],
          <div className="workspace-title" key="title">
            {product && <Stamp product={product} />}
            <div className="workspace-title-text">
              <h1 ref={titleRef} tabIndex={-1}>
                {product?.name ?? title}
              </h1>
              {product && (
                <p title={`${product.tracker} · ${product.repository}`} className="git-reference">
                  <GitProviderIcon provider={product.tracker} />
                  <span>
                    {product.tracker} · {product.repository}
                  </span>
                </p>
              )}
            </div>
          </div>,
          <WorkspaceSearch
            key="search"
            inputRef={searchTriggerRef}
            getEntries={searchEntries}
            onSelect={onSearchResult}
          />,
          <div className="workspace-actions" key="actions">
            {repositoryUrl && (
              <a
                className="repository-link"
                href={repositoryUrl}
                target="_blank"
                rel="noreferrer"
                aria-label="Код"
                title="Открыть репозиторий"
              >
                <Icon name="code" /> <span>Код</span>
              </a>
            )}
            {onCreate && (
              <Button
                size="md"
                variant="filled"
                icon={<Icon name="plus" />}
                aria-label="Создать проект"
                title="Создать проект"
                onClick={onCreate}
              />
            )}
            {chatTriggerRef && <span ref={chatTriggerRef} data-task-drop-zone="chat" />}
            {themeControl}
          </div>,
        ]}
      />
    </header>
  );
}

function Stamp({ product }) {
  return (
    <span aria-hidden="true" className={`stamp ${product.color}`}>
      {product.initials}
    </span>
  );
}
