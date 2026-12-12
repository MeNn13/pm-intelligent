import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Dialog,
  Glass,
  ScrollArea,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  Spinner,
  ToolbarTitle,
  useSidebar,
} from "glisse";
import { Button, Combobox, ContextMenu, SidebarTrigger, TabBar, Toolbar } from "../action/index.js";
import { Panel } from "../layout/Panel.jsx";
import { GitIcon } from "../layout/GitIcon.jsx";
import { Icon } from "../layout/Icon.jsx";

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
      {(message.tasks?.length > 0 || message.references?.length > 0) && (
        <ul className="chat-task-references" aria-label="Вложения сообщения">
          {message.tasks.map(({ projectName, issue }) => (
            <li className="git-reference" key={`${projectName}/${issue.number}`}>
              <GitIcon state={issue.state} /> {projectName} · #{issue.number}
            </li>
          ))}
          {message.references?.map(({ kind, id, label, title, projectName }) => (
            <li className="git-reference" key={`${kind}:${id}`}>
              <ReferenceIcon kind={kind} /> {projectName ? `${projectName} · ${label}` : title}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ReferenceIcon({ kind }) {
  if (kind === "result") return <Icon name="search" />;
  return <GitIcon kind={kind === "release" ? "tag" : "merge-request"} />;
}

function ChatSessions({ conversation, fullPage, stripRef }) {
  const { active, sessionItems, selectSession, addSession, deleteSession } = conversation;
  const [deleting, setDeleting] = useState(null);
  const contextSession = useRef(active);
  const picker = {
    "aria-label": "Сессии ИИ-менеджера",
    items: sessionItems,
    value: String(active),
    onValueChange: (value) => {
      if (value) selectSession(Number(value));
    },
  };

  return (
    <div className="chat-sessions">
      <ContextMenu
        className="chat-session-picker"
        aria-label="Действия сессии"
        onContextMenu={(event) => {
          const item = event.target.closest(".lg-tab, [role=option]");
          const session = sessionItems.find(({ label }) => label === item?.textContent.trim());
          contextSession.current = session ? Number(session.value) : active;
        }}
        items={[
          {
            label: "Удалить сессию",
            destructive: true,
            onSelect: () => setDeleting(contextSession.current),
          },
        ]}
      >
        {fullPage ? (
          <div className="chat-session-tabs" ref={stripRef}>
            <TabBar {...picker} />
          </div>
        ) : (
          <Combobox size="sm" readOnly {...picker} />
        )}
      </ContextMenu>
      <Button
        size="sm"
        icon={<Icon name="plus" />}
        aria-label="Новая сессия"
        title="Новая сессия"
        onClick={addSession}
      />
      <Dialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={`Удалить сессию ${deleting ?? ""}?`}
        description="Сообщения и черновик этой сессии будут удалены."
        actions={
          <>
            <Button onClick={() => setDeleting(null)}>Отмена</Button>
            <Button
              destructive
              onClick={() => {
                deleteSession(deleting);
                setDeleting(null);
              }}
            >
              Удалить
            </Button>
          </>
        }
      />
    </div>
  );
}

export function ManagerChat({
  triggerAnchor,
  product,
  projects,
  onChangeProject,
  conversation,
  chatIcon,
  closeIcon,
  onResize,
  taskRequest,
  fullPage,
  pageAnchor,
  onExpand,
  onCollapse,
}) {
  const {
    draft,
    attachments,
    referenceAttachments,
    messages,
    pending,
    canDiscuss,
    setDraft,
    removeTask,
    removeReference,
    send,
    active,
  } = conversation;
  const attachmentItems = [
    ...attachments.map(({ projectName, issue }) => ({
      key: `issue:${issue.number}`,
      title: issue.title,
      label: `${projectName} · #${issue.number}`,
      icon: <GitIcon state={issue.state} />,
      remove: () => removeTask(issue.number),
    })),
    ...referenceAttachments.map(({ projectName, kind, id, label, title }) => ({
      key: `${kind}:${id}`,
      title,
      label: projectName ? `${projectName} · ${label}` : label,
      icon: <ReferenceIcon kind={kind} />,
      remove: () => removeReference(kind, id),
    })),
  ];
  const canSend = canDiscuss && !pending && (!!draft.trim() || attachmentItems.length > 0);
  const projectPickerId = useId();
  const sidebar = useSidebar();
  const open = fullPage || (sidebar.isMobile ? sidebar.openMobile : sidebar.open);
  const log = useRef(null);
  const sessionStrip = useRef(null);
  const draftField = useRef(null);
  const handledTask = useRef(null);

  useEffect(() => {
    if (open && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [open, fullPage, product.repositoryUrl, active, messages.length, pending]);

  useEffect(() => {
    if (!open) return;
    const strip = sessionStrip.current;
    const selected = strip?.querySelector(".lg-tab[data-selected]");
    if (!selected) return;
    const available = strip.getBoundingClientRect();
    const tab = selected.getBoundingClientRect();
    if (tab.right > available.right) strip.scrollLeft += tab.right - available.right + 4;
    if (tab.left < available.left) strip.scrollLeft -= available.left - tab.left + 4;
  }, [open, fullPage, pageAnchor, product.repositoryUrl, active]);

  useEffect(() => {
    if (!taskRequest || handledTask.current === taskRequest) return;
    handledTask.current = taskRequest;
    if (!fullPage) {
      if (sidebar.isMobile) sidebar.setOpenMobile(true);
      else sidebar.setOpen(true);
    }
    requestAnimationFrame(() => draftField.current?.focus({ preventScroll: true }));
  }, [taskRequest, sidebar, fullPage]);

  const Container = fullPage ? Panel : Sidebar;
  const panel = (
    <Container
      {...(fullPage ? {} : { side: "end" })}
      aria-label="Чат ИИ-менеджера"
      className={fullPage ? "manager-page" : "manager-sidebar"}
      data-task-drop-zone={open ? "chat" : undefined}
    >
      {!fullPage && !sidebar.isMobile && open && <ChatResize onResize={onResize} />}
      <SidebarHeader className="manager-chat-header">
        <Toolbar
          aria-label="Управление чатом"
          items={[
            <ToolbarTitle
              key="title"
              title={fullPage ? "Чат" : "ИИ-менеджер"}
              subtitle={fullPage ? undefined : product.name}
            />,
            "spacer",
            <Button
              key="expand"
              size="sm"
              aria-label={fullPage ? "Вернуться к панели чата" : "Развернуть ИИ-менеджера"}
              title={fullPage ? "Вернуться к панели чата" : "Развернуть ИИ-менеджера"}
              icon={<Icon name={fullPage ? "collapse" : "expand"} />}
              onClick={() => {
                if (fullPage) {
                  if (sidebar.isMobile) sidebar.setOpenMobile(true);
                  else sidebar.setOpen(true);
                  onCollapse();
                } else {
                  sidebar.toggleSidebar();
                  onExpand();
                }
              }}
            />,
            ...(!fullPage
              ? [
                  <Button
                    key="close"
                    size="sm"
                    aria-label="Закрыть чат"
                    icon={closeIcon}
                    onClick={sidebar.toggleSidebar}
                  />,
                ]
              : []),
          ]}
        />
        {fullPage && (
          <label className="chat-project-picker" htmlFor={projectPickerId}>
            Проект
            <Combobox
              id={projectPickerId}
              readOnly
              size="sm"
              items={projects.map(({ repositoryUrl, name }) => ({
                value: repositoryUrl,
                label: name,
              }))}
              value={product.repositoryUrl}
              onValueChange={(value) => {
                if (value) onChangeProject(value);
              }}
            />
          </label>
        )}
        <ChatSessions
          key={product.repositoryUrl}
          conversation={conversation}
          fullPage={fullPage}
          stripRef={sessionStrip}
        />
      </SidebarHeader>
      <SidebarContent className="manager-content">
        <ScrollArea className="chat-log" ref={log} role="log" aria-label="Сообщения">
          {!canDiscuss && <p>У вас нет разрешения на просмотр задач этого проекта.</p>}
          {messages.map((message, index) => (
            <div className="chat-turn" key={index}>
              <ChatQuestion message={message} />
              <p className="chat-answer">{message.answer}</p>
            </div>
          ))}
          {pending && (
            <div className="chat-turn">
              <ChatQuestion message={pending} />
              <output className="chat-thinking">
                <Spinner size="sm" aria-hidden="true" />
                {pending.progress}
              </output>
            </div>
          )}
        </ScrollArea>
      </SidebarContent>
      <SidebarFooter>
        {attachmentItems.length > 0 && (
          <ul className="chat-attachments" aria-label="Вложения">
            {attachmentItems.map(({ key, title, label, icon, remove }) => (
              <li key={key}>
                {icon}
                <div className="chat-attachment-label">
                  <strong>{title}</strong>
                  <span className="muted">{label}</span>
                </div>
                <Button
                  size="sm"
                  icon={closeIcon}
                  aria-label={`Убрать вложение ${label}`}
                  onClick={remove}
                />
              </li>
            ))}
          </ul>
        )}
        <div className="chat-prompts">
          <Button
            size="sm"
            disabled={!canDiscuss || !!pending}
            onClick={() => send("Подведи итоги спринта")}
          >
            Подведи итоги спринта
          </Button>
          <Button
            size="sm"
            disabled={!canDiscuss || !!pending}
            onClick={() => send("Что взять в работу?")}
          >
            Что взять в работу?
          </Button>
        </div>
        <form
          className="chat-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (canSend) send(draft);
          }}
        >
          <Glass variant="clear" className="chat-composer">
            <textarea
              ref={draftField}
              rows={1}
              aria-label="Сообщение ИИ-менеджеру"
              placeholder="Написать сообщение…"
              value={draft}
              disabled={!canDiscuss}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing)
                  return;
                event.preventDefault();
                event.currentTarget.form.requestSubmit();
              }}
            />
          </Glass>
          <Button
            size="lg"
            type="submit"
            variant="filled"
            icon={<Icon name="send" />}
            aria-label="Отправить"
            title="Отправить"
            disabled={!canSend}
          />
        </form>
      </SidebarFooter>
    </Container>
  );
  if (fullPage) return pageAnchor ? createPortal(panel, pageAnchor) : null;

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
      {panel}
    </>
  );
}
