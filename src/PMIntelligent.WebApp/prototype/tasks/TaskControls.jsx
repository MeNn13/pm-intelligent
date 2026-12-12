import { createContext, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ContextMenu } from "../action/index.js";
import { GitIcon } from "../layout/GitIcon.jsx";
import { Icon } from "../layout/Icon.jsx";
import { labelNames, assignees, colors } from "../data/workspace.js";

const DragTaskContext = createContext(null);

export function Tags({ labels }) {
  return labels.map((label) => (
    <span className={`tag ${colors[label] ?? "slate"}`} key={label}>
      <GitIcon kind="tag" />
      {labelNames[label] ?? label}
    </span>
  ));
}

export function Avatar({ name }) {
  return (
    <span className={`avatar person-${assignees.indexOf(name)}`} aria-hidden="true" title={name}>
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word[0])
        .join("")}
    </span>
  );
}

export function KanbanCardContent({ projectName, issue }) {
  return (
    <>
      <strong className="git-reference">
        <GitIcon state={issue.state} />
        {issue.title}
      </strong>
      <span className="kanban-task-meta">
        <span>
          {projectName} · #{issue.number}
        </span>
        {issue.assignees[0] && <Avatar name={issue.assignees[0]} />}
      </span>
    </>
  );
}

export function TaskMenu({ projectName, issue, onAsk, moveTargets = [], children }) {
  const { startDrag, preventClick, canAsk, onMove } = useContext(DragTaskContext);
  const canDiscuss = canAsk(projectName);
  if (!canDiscuss && !moveTargets.length) return <div className="task-menu">{children}</div>;

  return (
    <ContextMenu
      className="task-menu"
      aria-label={`Действия задачи #${issue.number}`}
      onPointerDown={(event) => startDrag(event, { projectName, issue, moveTargets })}
      onClickCapture={preventClick}
      items={[
        ...(canDiscuss
          ? [
              {
                label: "Задать вопрос ИИ",
                icon: <GitIcon state={issue.state} />,
                onSelect: () => onAsk(projectName, issue.number),
              },
            ]
          : []),
        ...moveTargets.map((label) => ({
          label: `Переместить в ${labelNames[label]}`,
          onSelect: () => onMove(projectName, issue.number, label),
        })),
      ]}
    >
      {children}
    </ContextMenu>
  );
}

export function SearchResultActions({ entry, children }) {
  const { startDrag, preventClick, canAsk, onAskReference } = useContext(DragTaskContext);
  const reference = entry.assistant;
  if (!reference || !canAsk(reference.projectName)) return children;
  const item = {
    projectName: reference.projectName,
    reference,
    title: entry.title,
    detail: entry.detail,
    moveTargets: [],
  };
  return (
    <ContextMenu
      aria-label="Действия результата поиска"
      onPointerDown={(event) => startDrag(event, item)}
      onClickCapture={preventClick}
      items={[
        {
          label: "Задать вопрос ИИ",
          onSelect: () => onAskReference(reference.projectName, reference),
        },
      ]}
    >
      {children}
    </ContextMenu>
  );
}

function dropZone(event) {
  return document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-task-drop-zone]");
}

function movePreview(card, { x, y, offsetX, offsetY }) {
  const left = Math.max(0, Math.min(x + offsetX, innerWidth - card.offsetWidth));
  const top = Math.max(0, Math.min(y + offsetY, innerHeight - card.offsetHeight));
  card.style.translate = `${left}px ${top}px`;
}

export function TaskDragProvider({ onDrop, onMove, canAsk, children }) {
  const [preview, setPreview] = useState(null);
  const cardRef = useRef(null);
  const cancelDrag = useRef(null);
  const location = useRef(null);
  const draggedSource = useRef(null);
  useEffect(() => () => cancelDrag.current?.(), []);

  function startDrag(event, item) {
    if (!event.isPrimary || event.button !== 0) return;
    if (event.pointerType === "touch" && !item.moveTargets.length) return;
    const origin = event.currentTarget;
    const button = event.target.closest("button");
    if (!button || button.disabled || !origin.contains(button)) return;
    cancelDrag.current?.();
    draggedSource.current = null;

    const { pointerId, clientX, clientY } = event;
    const isKanbanCard = button.classList.contains("kanban-task");
    const bounds = button.getBoundingClientRect();
    const offsetX = isKanbanCard ? bounds.left - clientX : 16;
    const offsetY = isKanbanCard ? bounds.top - clientY : 16;
    const board = item.moveTargets.length ? origin.closest(".kanban-scroll") : null;
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    let active = false;
    let target = null;
    let frame = 0;
    function validZone(next) {
      const zone = dropZone(next);
      if (zone?.dataset.taskDropZone === "kanban" && item.moveTargets.includes(zone.dataset.column))
        return zone;
      if (zone?.dataset.taskDropZone === "chat" && canAsk(item.projectName)) return zone;
      return null;
    }
    function cleanUp() {
      listeners.abort();
      cancelAnimationFrame(frame);
      target?.removeAttribute("data-task-over");
      if (origin.hasPointerCapture(pointerId)) origin.releasePointerCapture(pointerId);
      if (active) {
        button.removeAttribute("data-task-dragging");
        draggedSource.current = origin;
        setPreview(null);
      }
      cancelDrag.current = null;
    }

    function highlight(next) {
      const zone = validZone(next);
      if (zone === target) return;
      target?.removeAttribute("data-task-over");
      zone?.setAttribute("data-task-over", "");
      target = zone;
    }

    function scrollBoard() {
      frame = 0;
      const { x, y } = location.current;
      const { left, right, top, bottom } = board.getBoundingClientRect();
      if (x < left || x > right || y < top || y > bottom) return;
      const before = board.scrollLeft;
      if (x < left + 32) board.scrollLeft -= 10;
      if (x > right - 32) board.scrollLeft += 10;
      if (before === board.scrollLeft) return;
      highlight({ clientX: x, clientY: y });
      frame = requestAnimationFrame(scrollBoard);
    }

    function move(next) {
      if (next.pointerId !== pointerId) return;
      if (!origin.isConnected) return cleanUp();
      location.current = { x: next.clientX, y: next.clientY, offsetX, offsetY };
      if (!active && Math.hypot(next.clientX - clientX, next.clientY - clientY) < 7) return;
      next.preventDefault();
      if (!active) {
        active = true;
        origin.setPointerCapture(pointerId);
        if (isKanbanCard) button.setAttribute("data-task-dragging", "");
        setPreview({ ...item, cardWidth: isKanbanCard ? bounds.width : undefined });
      }
      if (cardRef.current) movePreview(cardRef.current, location.current);
      highlight(next);
      if (board && !frame) frame = requestAnimationFrame(scrollBoard);
    }

    function finish(next) {
      if (next.pointerId !== pointerId) return;
      const dropped = active && validZone(next);
      if (active) next.preventDefault();
      cleanUp();
      if (dropped?.dataset.taskDropZone === "kanban") {
        onMove(item.projectName, item.issue.number, dropped.dataset.column);
      } else if (dropped) {
        onDrop(item.projectName, item.reference ?? { kind: "issue", id: item.issue.number });
      }
    }

    cancelDrag.current = cleanUp;
    window.addEventListener("pointermove", move, { ...options, passive: false });
    window.addEventListener("pointerup", finish, options);
    window.addEventListener("pointercancel", cleanUp, options);
    window.addEventListener("blur", cleanUp, options);
    window.addEventListener(
      "keydown",
      (key) => {
        if (key.key === "Escape") cleanUp();
      },
      options,
    );
  }

  function preventClick(event) {
    if (
      event.detail === 0 ||
      draggedSource.current !== event.currentTarget ||
      !event.currentTarget.contains(event.target)
    )
      return;
    draggedSource.current = null;
    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <DragTaskContext.Provider
      value={{ startDrag, preventClick, canAsk, onMove, onAskReference: onDrop }}
    >
      {children}
      {preview &&
        createPortal(
          <div
            className={
              preview.cardWidth
                ? "task-drag-preview kanban-task kanban-drag-preview"
                : "task-drag-preview"
            }
            style={preview.cardWidth ? { width: preview.cardWidth } : undefined}
            aria-hidden="true"
            ref={(card) => {
              cardRef.current = card;
              if (card && location.current) movePreview(card, location.current);
            }}
          >
            {preview.cardWidth ? (
              <KanbanCardContent projectName={preview.projectName} issue={preview.issue} />
            ) : (
              <>
                {preview.reference?.kind === "result" ? (
                  <Icon name="search" />
                ) : (
                  <GitIcon
                    state={preview.issue?.state ?? preview.reference?.state}
                    kind={
                      preview.reference?.kind === "release"
                        ? "tag"
                        : preview.reference?.kind === "review"
                          ? "merge-request"
                          : undefined
                    }
                  />
                )}
                <div>
                  <strong>{preview.issue?.title ?? preview.title}</strong>
                  <span>
                    {preview.issue
                      ? `${preview.projectName} · #${preview.issue.number}`
                      : preview.detail}
                  </span>
                </div>
              </>
            )}
          </div>,
          document.body,
        )}
    </DragTaskContext.Provider>
  );
}
