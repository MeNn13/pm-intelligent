import {
  Button,
  Combobox,
  ContextMenu,
  Glass,
  Input,
  Modal,
  ScrollArea,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarTrigger,
  Spinner,
  Toolbar,
  ToolbarTitle,
  useSidebar,
} from "glisse";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { GitIcon, GitProviderIcon } from "./GitIcon.jsx";
import { gitServices, products as demoProducts, statuses } from "./workspace.js";

export function ProjectForm({
  projects = [],
  connections,
  initialProject,
  savedDraft,
  onDraftChange,
  onCreate,
  onCancel,
  demoIcon,
  submitLabel = "Создать",
  cancelLabel = "Отмена",
}) {
  const [error, setError] = useState(null);
  const services = Object.keys(connections);
  const [draft, setDraft] = useState(
    () =>
      savedDraft ?? {
        tracker: initialProject?.tracker ?? services[0],
        name: initialProject?.name ?? "",
        repository: initialProject?.repositoryUrl ?? "",
      },
  );
  const service = draft.tracker ?? services[0];
  const { name, repository } = draft;
  const serviceField = useRef(null);
  const host = gitServices[service]?.host;

  function updateDraft(changes) {
    const next = { ...draft, tracker: service, ...changes };
    setDraft(next);
    onDraftChange?.(next);
    setError(null);
  }

  function fieldError(field) {
    return error?.field === field ? (
      <p id={`project-${field}-error`} role="alert">
        {error.message}
      </p>
    ) : null;
  }

  useEffect(() => {
    function dismiss(event) {
      const input = serviceField.current;
      if (input?.getAttribute("aria-expanded") !== "true") return;
      const menu = document.getElementById(input.getAttribute("aria-controls"));
      if (
        input.closest(".lg-combobox")?.contains(event.target) ||
        menu?.closest(".lg-combobox-card")?.contains(event.target)
      )
        return;
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    }

    document.addEventListener("pointerdown", dismiss, true);
    return () => document.removeEventListener("pointerdown", dismiss, true);
  }, []);

  function fillDemo() {
    const example = demoProducts.find((item) => item.tracker === service);
    const available = demoProducts.find(
      (item) =>
        item.tracker === service &&
        projects.every(
          (project) => project.name !== item.name && project.repositoryUrl !== item.repositoryUrl,
        ),
    );
    const suffix = 1 + projects.length;
    updateDraft({
      name: available?.name ?? `Демо-проект ${suffix}`,
      repository:
        available?.repositoryUrl ??
        `https://${host}/${example.repository.split(" / ")[0]}/demo-${suffix}`,
    });
  }

  function create(event) {
    event.preventDefault();
    setError(onCreate({ ...draft, tracker: service }).error ?? null);
  }

  return (
    <form className="workspace-form project-form" onSubmit={create}>
      <label className="field" htmlFor="project-name">
        Название проекта
        <Input
          id="project-name"
          required
          pattern={".*\\S.*"}
          value={name}
          onValueChange={(value) => updateDraft({ name: value })}
          aria-invalid={error?.field === "name" || undefined}
          aria-describedby={error?.field === "name" ? "project-name-error" : undefined}
        />
      </label>
      {fieldError("name")}
      <label className="field" htmlFor="project-service">
        Интеграция
        <Combobox
          ref={serviceField}
          id="project-service"
          readOnly
          items={services.map((value) => ({
            value,
            label: `${value} · ${connections[value].account}`,
          }))}
          value={service}
          onValueChange={(value) => {
            if (value) updateDraft({ tracker: value });
          }}
          aria-invalid={error?.field === "tracker" || undefined}
          aria-describedby={error?.field === "tracker" ? "project-tracker-error" : undefined}
        />
      </label>
      {fieldError("tracker")}
      <label className="field" htmlFor="project-repo">
        URL репозитория
        <Input
          id="project-repo"
          type="url"
          required
          value={repository}
          onValueChange={(value) => updateDraft({ repository: value })}
          placeholder={host ? `https://${host}/team/repository` : undefined}
          aria-invalid={error?.field === "repository" || undefined}
          aria-describedby={error?.field === "repository" ? "project-repository-error" : undefined}
        />
      </label>
      {fieldError("repository")}
      <div className="actions project-form-actions">
        <Button size="sm" type="submit" variant="filled">
          {submitLabel}
        </Button>
        <Button size="sm" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button
          size="sm"
          className="demo-fill"
          icon={demoIcon}
          aria-label="Заполнить демо-данными"
          title="Заполнить демо-данными"
          disabled={!host}
          onClick={fillDemo}
        />
      </div>
    </form>
  );
}

export function Projects({
  projects,
  projectCatalog,
  connections,
  onSelect,
  onCreate,
  onSettings,
  creating,
  setCreating,
  demoIcon,
}) {
  return (
    <>
      <div className="project-cards">
        {projects.map((project) => (
          <ContextMenu
            key={project.name}
            className="project-menu"
            aria-label={`Действия проекта ${project.name}`}
            items={[
              {
                label: "Открыть проект",
                icon: <GitIcon />,
                onSelect: () => onSelect(project.name),
              },
              ...(onSettings
                ? [{ label: "Настройки", onSelect: () => onSettings(project.name) }]
                : []),
            ]}
          >
            <Glass variant="regular" className="content-card project-card">
              <div className="project-card-top">
                <span className={`stamp ${project.color}`} aria-hidden="true">
                  {project.initials}
                </span>
              </div>
              <h2>
                <button
                  type="button"
                  className="project-open"
                  aria-label={`Открыть проект ${project.name}`}
                  onClick={() => onSelect(project.name)}
                >
                  {project.name}
                </button>
              </h2>
              <p className="muted git-reference">
                <GitProviderIcon provider={project.tracker} /> {project.tracker} ·{" "}
                {project.repository}
              </p>
              {project.summary && <p className="muted project-summary">{project.summary}</p>}
            </Glass>
          </ContextMenu>
        ))}
      </div>
      <Modal
        className="workspace-modal"
        open={creating}
        onOpenChange={(open) => {
          setCreating(open);
        }}
      >
        <Modal.Header>
          <Modal.Title>Создать проект</Modal.Title>
          <Modal.Close size="sm" aria-label="Закрыть" />
        </Modal.Header>
        <Modal.Body>
          <ProjectForm
            projects={projectCatalog}
            connections={connections}
            demoIcon={demoIcon}
            onCancel={() => setCreating(false)}
            onCreate={(draft) => {
              const result = onCreate(draft);
              if (result.product) setCreating(false);
              return result;
            }}
          />
        </Modal.Body>
      </Modal>
    </>
  );
}

function completedLastWeek(project) {
  return project.issues.filter(({ previousSprint, state }) => previousSprint && state === "closed");
}

function Connection({ project, integration }) {
  return (
    <>
      <h2>Подключение</h2>
      <dl className="properties connection-properties">
        <div>
          <dt>Сервис</dt>
          <dd className="git-reference">
            <GitProviderIcon provider={project.tracker} />
            {project.tracker}
          </dd>
        </div>
        <div>
          <dt className="git-reference">
            <GitIcon kind="repository" />
            Репозиторий
          </dt>
          <dd>
            <a href={project.repositoryUrl} target="_blank" rel="noreferrer">
              {project.repositoryUrl}
            </a>
          </dd>
        </div>
        <div>
          <dt>Аккаунт интеграции</dt>
          <dd>{integration?.account ?? "Не подключён"}</dd>
        </div>
        <div>
          <dt>Статус</dt>
          <dd>
            <span className="issue-status">
              {integration ? "Подключён" : "Ожидает подключения"}
            </span>
          </dd>
        </div>
        <div>
          <dt>Проверено</dt>
          <dd>{integration?.checked ?? "—"}</dd>
        </div>
        <div>
          <dt className="git-reference">
            <GitIcon />
            Задач в проекте
          </dt>
          <dd>{project.issues.length}</dd>
        </div>
      </dl>
      <p className="muted connection-note">
        Репозиторий использует токен интеграции {project.tracker}.
      </p>
    </>
  );
}

export function Settings({ projects, project, integration, onSelect }) {
  return (
    <Glass className="content-card settings-card">
      <div className="settings-controls">
        <Combobox
          aria-label="Проект"
          className="project-combobox"
          empty="Проекты не найдены"
          value={project.name}
          onValueChange={(name) => {
            if (projects.some((entry) => entry.name === name)) onSelect(name);
          }}
          items={projects.map(({ name }) => ({ value: name, label: name }))}
        />
      </div>
      <Connection project={project} integration={integration} />
    </Glass>
  );
}

function ChatResize({ onResize }) {
  const drag = useRef(null);
  const [width, setWidth] = useState(335);
  const [maxWidth, setMaxWidth] = useState(680);
  const handle = useRef(null);

  useEffect(() => {
    const panel = handle.current.closest(".lg-sidebar-panel");
    const observer = new ResizeObserver(() => {
      setWidth(Math.round(panel.getBoundingClientRect().width));
      setMaxWidth(Math.min(680, Math.floor(window.innerWidth * 0.52)));
    });
    observer.observe(panel);
    observer.observe(document.documentElement);
    return () => observer.disconnect();
  }, []);

  function resize(nextWidth) {
    onResize(Math.min(maxWidth, Math.max(300, nextWidth)));
  }

  // A focusable window splitter uses the interactive ARIA separator pattern.
  /* oxlint-disable jsx-a11y/prefer-tag-over-role */
  return (
    <div
      ref={handle}
      className="chat-resize"
      role="separator"
      tabIndex={0}
      aria-label="Ширина чата"
      aria-orientation="vertical"
      aria-valuemin={300}
      aria-valuemax={maxWidth}
      aria-valuenow={Math.min(maxWidth, Math.max(300, width))}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        event.currentTarget.focus({ preventScroll: true });
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.dataset.dragging = "";
        drag.current = {
          x: event.clientX,
          width: event.currentTarget.closest(".lg-sidebar-panel").offsetWidth,
        };
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId) && drag.current) {
          resize(drag.current.width + drag.current.x - event.clientX);
        }
      }}
      onLostPointerCapture={(event) => {
        drag.current = null;
        delete event.currentTarget.dataset.dragging;
      }}
      onKeyDown={(event) => {
        const panelWidth = event.currentTarget.closest(".lg-sidebar-panel").offsetWidth;
        const sizes = {
          ArrowLeft: panelWidth + 24,
          ArrowRight: panelWidth - 24,
          Home: 300,
          End: maxWidth,
        };
        if (!Object.hasOwn(sizes, event.key)) return;
        event.preventDefault();
        resize(sizes[event.key]);
      }}
    />
  );
  /* oxlint-enable jsx-a11y/prefer-tag-over-role */
}

function ChatQuestion({ message }) {
  return (
    <div className="chat-question">
      <p>{message.question}</p>
      {message.tasks?.length > 0 && (
        <ul className="chat-task-references" aria-label="Задачи сообщения">
          {message.tasks.map(({ projectName, issue }) => (
            <li className="git-reference" key={`${projectName}/${issue.number}`}>
              <GitIcon state={issue.state} /> {projectName} · #{issue.number}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ManagerChat({
  triggerAnchor,
  project,
  projects,
  chatIcon,
  closeIcon,
  onResize,
  taskRequest,
  canReadTasks,
}) {
  const [draft, setDraft] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [messages, setMessages] = useState([]);
  const [pending, setPending] = useState(null);
  const [progress, setProgress] = useState("");
  const sidebar = useSidebar();
  const open = sidebar.isMobile ? sidebar.openMobile : sidebar.open;
  const thread = messages.filter((message) => message.project === project.name);
  const waiting = pending?.project === project.name;
  const log = useRef(null);
  const draftField = useRef(null);
  const handledTask = useRef(null);
  const addAttachment = useCallback(
    ({ projectName, issueNumber }) => {
      const source = projects.find(({ name }) => name === projectName);
      if (!source?.issues.some(({ number }) => number === issueNumber)) return;
      setAttachments((current) =>
        current.some((item) => item.projectName === projectName && item.issueNumber === issueNumber)
          ? current
          : [...current, { projectName, issueNumber }],
      );
    },
    [projects],
  );
  const attached = attachments.flatMap(({ projectName, issueNumber }) => {
    const source = projects.find(({ name }) => name === projectName);
    const issue = source?.issues.find(({ number }) => number === issueNumber);
    return issue ? [{ projectName, issue }] : [];
  });
  useEffect(() => {
    if (open && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [open, project.name, thread.length, waiting]);

  useEffect(() => {
    if (!taskRequest || handledTask.current === taskRequest) return;
    handledTask.current = taskRequest;
    addAttachment(taskRequest);
    if (sidebar.isMobile) sidebar.setOpenMobile(true);
    else sidebar.setOpen(true);
    requestAnimationFrame(() => draftField.current?.focus({ preventScroll: true }));
  }, [taskRequest, sidebar, addAttachment]);

  useEffect(() => {
    if (!pending) return;
    const timers = [
      setTimeout(() => setProgress("Сверяю задачи проекта"), 850),
      setTimeout(() => setProgress("Готовлю ответ"), 1750),
      setTimeout(() => {
        setMessages((current) => [...current, pending]);
        setPending(null);
      }, 2700),
    ];
    return () => timers.forEach(clearTimeout);
  }, [pending]);

  function send(text) {
    const question =
      text.trim() || (attached.length ? "Предложи следующий шаг по этим задачам" : "");
    if (!question || pending) return;
    const closed = completedLastWeek(project);
    const openIssue = project.issues.find(({ state }) => state === "open");
    const answer = attached.length
      ? attached
          .map(
            ({ projectName, issue }) =>
              `${projectName} #${issue.number} «${issue.title}» — ${statuses[issue.state].toLowerCase()}. ${issue.state === "closed" ? "Проверьте, где команда использует результат." : "Уточните критерии готовности и зависимости перед планированием."}`,
          )
          .join("\n\n")
      : !canReadTasks
        ? "У вас нет разрешения на просмотр задач этого проекта."
        : /итог|спринт|недел/i.test(question)
          ? closed.length
            ? `За прошлую неделю завершены задачи: ${closed.map(({ title }) => `«${title}»`).join(", ")}.`
            : "За прошлую неделю у этого проекта нет завершённых задач в демо-данных."
          : openIssue
            ? `Предлагаю обсудить #${openIssue.number} «${openIssue.title}» на планировании. Уточните, кого затрагивает задача и какой результат нужен команде.`
            : "У проекта пока нет открытых задач для обсуждения.";
    setProgress("Читаю запрос");
    setPending({
      project: project.name,
      question,
      tasks: attached,
      answer,
    });
    setDraft("");
    setAttachments([]);
  }

  return (
    <>
      {triggerAnchor &&
        createPortal(
          <SidebarTrigger
            size="md"
            aria-label={open ? "Скрыть чат ИИ-менеджера" : "Открыть чат ИИ-менеджера"}
            title={open ? "Скрыть чат ИИ-менеджера" : "Открыть чат ИИ-менеджера"}
            className="manager-button"
            icon={chatIcon}
          >
            ИИ-менеджер
          </SidebarTrigger>,
          triggerAnchor,
        )}
      <Sidebar
        side="end"
        aria-label="Чат ИИ-менеджера"
        className="manager-sidebar"
        data-task-drop-zone={open ? "chat" : undefined}
      >
        {!sidebar.isMobile && open && <ChatResize onResize={onResize} />}
        <SidebarHeader>
          <Toolbar
            aria-label="Управление чатом"
            items={[
              <ToolbarTitle key="title" title="ИИ-менеджер" />,
              "spacer",
              <Button
                key="close"
                size="sm"
                aria-label="Закрыть чат"
                icon={closeIcon}
                onClick={sidebar.toggleSidebar}
              />,
            ]}
          />
        </SidebarHeader>
        <SidebarContent className="manager-content">
          <ScrollArea className="chat-log" ref={log} role="log" aria-label="Сообщения">
            {thread.map((message, index) => (
              <div className="chat-turn" key={index}>
                <ChatQuestion message={message} />
                <p className="chat-answer">{message.answer}</p>
              </div>
            ))}
            {waiting && (
              <div className="chat-turn">
                <ChatQuestion message={pending} />
                <output className="chat-thinking">
                  <Spinner size="sm" aria-hidden="true" />
                  {progress}
                </output>
              </div>
            )}
          </ScrollArea>
        </SidebarContent>
        <SidebarFooter>
          {attached.length > 0 && (
            <ul className="chat-attachments" aria-label="Прикреплённые задачи">
              {attached.map(({ projectName, issue }) => (
                <li key={`${projectName}/${issue.number}`}>
                  <GitIcon state={issue.state} />
                  <div className="chat-attachment-label">
                    <strong>{issue.title}</strong>
                    <span className="muted">
                      {projectName} · #{issue.number}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    icon={closeIcon}
                    aria-label={`Убрать задачу #${issue.number}`}
                    onClick={() =>
                      setAttachments((current) =>
                        current.filter(
                          (item) =>
                            item.projectName !== projectName || item.issueNumber !== issue.number,
                        ),
                      )
                    }
                  />
                </li>
              ))}
            </ul>
          )}
          <div className="chat-prompts">
            <Button size="sm" disabled={!!pending} onClick={() => send("Подведи итоги спринта")}>
              Подведи итоги спринта
            </Button>
            <Button size="sm" disabled={!!pending} onClick={() => send("Что взять в работу?")}>
              Что взять в работу?
            </Button>
          </div>
          <form
            className="chat-form"
            onSubmit={(event) => {
              event.preventDefault();
              send(draft);
            }}
          >
            <Input
              ref={draftField}
              aria-label="Сообщение ИИ-менеджеру"
              placeholder="Написать сообщение…"
              value={draft}
              onValueChange={setDraft}
            />
            <Button
              size="sm"
              type="submit"
              variant="filled"
              disabled={(!draft.trim() && !attached.length) || !!pending}
            >
              Отправить
            </Button>
          </form>
        </SidebarFooter>
      </Sidebar>
    </>
  );
}
