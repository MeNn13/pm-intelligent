import { useEffect, useId, useRef, useState } from "react";
import { Glass, ScrollArea, Toolbar } from "glisse";
import { SearchField, TabBar } from "../action/index.js";
import { searchWorkspace } from "../app/workspaceSearch.js";
import { Icon } from "./Icon.jsx";
import { SearchResultActions } from "../tasks/TaskControls.jsx";

const categories = {
  sections: { label: "Разделы", icon: "sidebar" },
  projects: { label: "Проекты", icon: "projects" },
  tasks: { label: "Задачи", icon: "allIssues" },
  git: { label: "Git", icon: "code" },
};

function categoryOf(entry) {
  if (entry.category) return entry.category;
  if (entry.task) return "tasks";
  return entry.screen.view === "product" ? "projects" : "sections";
}

export function WorkspaceSearch({ inputRef, getEntries, onSelect }) {
  const id = useId();
  const panel = useRef(null);
  const scroller = useRef(null);
  const shell = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const entries = open ? getEntries() : [];
  const filtered =
    category === "all" ? entries : entries.filter((entry) => categoryOf(entry) === category);
  const results = (query.trim() ? searchWorkspace(filtered, query) : filtered).slice(0, 10);

  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
  }, [category, query]);

  useEffect(() => {
    if (!open) return;
    function dismiss(event) {
      if (
        !shell.current.contains(event.target) &&
        !event.target.closest?.('[aria-label="Действия результата поиска"]')
      )
        setOpen(false);
    }
    function dismissOnEscape(event) {
      if (event.key !== "Escape" || !shell.current.contains(event.target)) return;
      event.preventDefault();
      inputRef.current.focus({ preventScroll: true });
      setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [open, inputRef]);

  function choose(entry) {
    inputRef.current.focus({ preventScroll: true });
    setOpen(false);
    setQuery("");
    setCategory("all");
    onSelect(entry);
  }

  return (
    <div className="workspace-search-shell" ref={shell}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (results[0]) choose(results[0]);
        }}
      >
        <SearchField
          ref={inputRef}
          size="md"
          aria-label="Поиск по рабочему пространству"
          placeholder="Поиск по рабочему пространству"
          aria-controls={open ? id : undefined}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          value={query}
          onValueChange={(value) => {
            setQuery(value);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key !== "ArrowDown") return;
            const firstResult = panel.current?.querySelector(".workspace-search-results button");
            if (firstResult) {
              event.preventDefault();
              firstResult.focus();
            }
          }}
        />
      </form>
      {open && (
        <section id={id} aria-label="Результаты поиска">
          <Glass ref={panel} className="workspace-search" variant="clear">
            <Toolbar
              className="workspace-search-toolbar"
              aria-label="Фильтры поиска"
              items={[
                <TabBar
                  key="categories"
                  className="workspace-search-filters"
                  aria-label="Категории результатов"
                  items={[
                    { value: "all", label: "Все" },
                    ...Object.entries(categories)
                      .filter(([key]) => entries.some((entry) => categoryOf(entry) === key))
                      .map(([value, { label }]) => ({ value, label })),
                  ]}
                  value={category}
                  onValueChange={setCategory}
                />,
              ]}
            />
            <ScrollArea className="workspace-search-scroll" ref={scroller} bar={46}>
              {results.length ? (
                <ul className="workspace-search-results">
                  {results.map((entry) => {
                    const { label, icon } = categories[categoryOf(entry)];
                    return (
                      <li key={entry.id}>
                        <SearchResultActions entry={entry}>
                          <button
                            type="button"
                            onClick={() => choose(entry)}
                            onKeyDown={(event) => {
                              const row = event.currentTarget.closest("li");
                              if (event.key === "ArrowDown") {
                                event.preventDefault();
                                row.nextElementSibling?.querySelector("button")?.focus();
                              } else if (event.key === "ArrowUp") {
                                event.preventDefault();
                                (
                                  row.previousElementSibling?.querySelector("button") ??
                                  inputRef.current
                                ).focus();
                              }
                            }}
                          >
                            <Icon name={icon} />
                            <span>
                              <strong>{entry.title}</strong>
                              <small className="muted">{entry.detail}</small>
                            </span>
                            <small className="muted workspace-search-kind">{label}</small>
                          </button>
                        </SearchResultActions>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="muted workspace-search-empty">Ничего не найдено.</p>
              )}
            </ScrollArea>
          </Glass>
        </section>
      )}
    </div>
  );
}
