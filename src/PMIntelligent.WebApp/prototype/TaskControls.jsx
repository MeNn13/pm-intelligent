import { ContextMenu } from "glisse";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { GitIcon } from "./GitIcon.jsx";
import { assignees, colors, labelNames } from "./workspace.js";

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

export function TaskMenu({ projectName, issue, onAsk, children }) {
  const { startDrag, preventClick, canAsk } = useContext(DragTaskContext);
  if (!canAsk(projectName)) return <div className="task-menu">{children}</div>;

  return (
    <ContextMenu
      className="task-menu"
      aria-label={`Действия задачи #${issue.number}`}
      onPointerDown={(event) => startDrag(event, { projectName, issue })}
      onClickCapture={preventClick}
      items={[
        {
          label: "Задать вопрос ИИ",
          icon: <GitIcon state={issue.state} />,
          onSelect: () => onAsk(projectName, issue.number),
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

function movePreview(card, { x, y }) {
  const left = Math.max(8, Math.min(x + 16, innerWidth - card.offsetWidth - 8));
  const top = Math.max(8, Math.min(y + 16, innerHeight - card.offsetHeight - 8));
  card.style.translate = `${left}px ${top}px`;
}

export function TaskDragProvider({ onDrop, canAsk, children }) {
  const [preview, setPreview] = useState(null);
  const cardRef = useRef(null);
  const cancelDrag = useRef(null);
  const location = useRef(null);
  const draggedSource = useRef(null);
  useEffect(() => () => cancelDrag.current?.(), []);

  function startDrag(event, item) {
    if (!event.isPrimary || event.button !== 0 || event.pointerType === "touch") return;
    const origin = event.currentTarget;
    const button = event.target.closest("button");
    if (!button || button.disabled || !origin.contains(button)) return;
    cancelDrag.current?.();
    draggedSource.current = null;

    const { pointerId, clientX, clientY } = event;
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    let active = false;
    let target = null;
    function cleanUp() {
      listeners.abort();
      target?.removeAttribute("data-task-over");
      if (origin.hasPointerCapture(pointerId)) origin.releasePointerCapture(pointerId);
      if (active) {
        draggedSource.current = origin;
        setPreview(null);
      }
      cancelDrag.current = null;
    }

    function move(next) {
      if (next.pointerId !== pointerId) return;
      if (!origin.isConnected) return cleanUp();
      location.current = { x: next.clientX, y: next.clientY };
      if (!active && Math.hypot(next.clientX - clientX, next.clientY - clientY) < 7) return;
      next.preventDefault();
      if (!active) {
        active = true;
        origin.setPointerCapture(pointerId);
        setPreview(item);
      }
      if (cardRef.current) movePreview(cardRef.current, location.current);
      const zone = dropZone(next);
      if (zone !== target) {
        target?.removeAttribute("data-task-over");
        zone?.setAttribute("data-task-over", "");
        target = zone;
      }
    }

    function finish(next) {
      if (next.pointerId !== pointerId) return;
      const dropped = active && dropZone(next);
      if (active) next.preventDefault();
      cleanUp();
      if (dropped) onDrop(item.projectName, item.issue.number);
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
    <DragTaskContext.Provider value={{ startDrag, preventClick, canAsk }}>
      {children}
      {preview &&
        createPortal(
          <div
            className="task-drag-preview"
            aria-hidden="true"
            ref={(card) => {
              cardRef.current = card;
              if (card && location.current) movePreview(card, location.current);
            }}
          >
            <GitIcon state={preview.issue.state} />
            <div>
              <strong>{preview.issue.title}</strong>
              <span>
                {preview.projectName} · #{preview.issue.number}
              </span>
            </div>
          </div>,
          document.body,
        )}
    </DragTaskContext.Provider>
  );
}
