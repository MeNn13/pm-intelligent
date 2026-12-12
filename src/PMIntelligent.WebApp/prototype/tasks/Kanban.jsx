import { useEffect, useRef, useState } from "react";
import { Button, Menu } from "../action/index.js";
import { Tags, KanbanCardContent, TaskMenu } from "./TaskControls.jsx";
import { labels, labelNames } from "../data/workspace.js";

const columnIcons = {
  hide: "m14 6-6 6 6 6",
  show: "m10 6 6 6-6 6",
  columns: "M3 5h18v14H3zM9 5v14m6-14v14",
};
const previousDefaultOrder = [
  "InProgres",
  "backlog",
  "todo",
  "totest",
  "testing",
  "torelise",
  "done",
];

function ColumnIcon({ name }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={columnIcons[name]} />
    </svg>
  );
}

export function Kanban({ entries, filter, onOpen, onAsk, canMoveTask, layout, onLayoutChange }) {
  const stages = Map.groupBy(entries, ({ issue }) => issue.labels[0]);
  const savedOrder = layout?.order ?? labels;
  const previousDefault =
    savedOrder.length === previousDefaultOrder.length &&
    previousDefaultOrder.every((label, index) => savedOrder[index] === label);
  const orderWithReview =
    savedOrder.includes("review") || !savedOrder.includes("totest")
      ? savedOrder
      : savedOrder.flatMap((label) => (label === "totest" ? ["review", label] : [label]));
  const order = [...new Set([...(previousDefault ? labels : orderWithReview), ...labels])].filter(
    (label) => labels.includes(label),
  );
  const savedHidden = previousDefault && !layout.hidden?.length ? undefined : layout?.hidden;
  const hidden = (savedHidden ?? ["done"]).filter((label) => labels.includes(label));
  const revealDone = filter !== "open" && !layout?.doneVisibilitySet && stages.has("done");
  const visible = order.filter(
    (label) => !hidden.includes(label) || (label === "done" && revealDone),
  );
  const collapsed = new Set(layout?.collapsed);
  const collapsedCount = visible.filter((label) => collapsed.has(label)).length;
  const expandedCount = visible.length - collapsedCount;
  const viewport = useRef(null);
  const gesture = useRef(null);
  const pan = useRef(null);
  const [drag, setDrag] = useState(null);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => () => cancelAnimationFrame(gesture.current?.frame), []);

  function toggleColumn(label) {
    const show = !visible.includes(label);
    onLayoutChange({
      ...layout,
      order,
      hidden: show ? hidden.filter((item) => item !== label) : [...new Set([...hidden, label])],
      ...(label === "done" ? { doneVisibilitySet: true } : {}),
    });
    setAnnouncement(`Колонка ${labelNames[label]} ${show ? "показана" : "скрыта"}`);
  }

  function toggleCollapsed(label) {
    if (collapsed.has(label)) collapsed.delete(label);
    else collapsed.add(label);
    onLayoutChange({ ...layout, order, hidden, collapsed: [...collapsed] });
  }

  function moveColumn(label, target) {
    if (!target || target === label) return;
    const nextVisible = visible.filter((item) => item !== label);
    const position = visible.indexOf(target);
    nextVisible.splice(position, 0, label);
    let index = 0;
    onLayoutChange({
      ...layout,
      order: order.map((item) => (visible.includes(item) ? nextVisible[index++] : item)),
      hidden,
    });
    setAnnouncement(
      `Колонка ${labelNames[label]} перемещена на позицию ${position + 1} из ${visible.length}`,
    );
  }

  function destination(scroll, { x, y }) {
    const bounds = scroll.getBoundingClientRect();
    if (
      x < bounds.left - 24 ||
      x > bounds.right + 24 ||
      y < bounds.top - 24 ||
      y > bounds.bottom + 24
    )
      return null;
    let nearest = null;
    let best = Infinity;
    for (const column of scroll.querySelectorAll("[data-column]")) {
      const left = column.offsetParent.getBoundingClientRect().left + column.offsetLeft;
      const distance = Math.abs(x - (left + column.offsetWidth / 2));
      if (distance < best) {
        nearest = column.dataset.column;
        best = distance;
      }
    }
    return nearest;
  }

  function track() {
    const current = gesture.current;
    const scroll = viewport.current;
    if (!current || !scroll) return;
    current.frame = 0;
    const { left, right, top, bottom } = scroll.getBoundingClientRect();
    const { x, y } = current;
    const edge = 32;
    const nearLeft = x >= left - edge && x < left + edge;
    const nearRight = x <= right + edge && x > right - edge;
    const previous = scroll.scrollLeft;
    if (y >= top - 24 && y <= bottom + 24) {
      scroll.scrollLeft += (Number(nearRight) - Number(nearLeft)) * 12;
    }
    const target = destination(scroll, current);
    setDrag({
      label: current.label,
      target,
      offset: x - current.startX + scroll.scrollLeft - current.startScroll,
      step: current.width + 8,
    });
    if (scroll.scrollLeft !== previous) current.frame = requestAnimationFrame(track);
  }

  function startMove(event, label) {
    if (!event.isPrimary || event.button !== 0 || gesture.current) return;
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = {
      label,
      id: event.pointerId,
      startX: event.clientX,
      startScroll: viewport.current.scrollLeft,
      width: event.currentTarget.closest("[data-column]").offsetWidth,
      x: event.clientX,
      y: event.clientY,
      active: false,
      target: null,
      frame: 0,
    };
  }

  function updateMove(event) {
    const current = gesture.current;
    if (!current || event.pointerId !== current.id) return;
    if (!current.active && Math.abs(event.clientX - current.startX) < 6) return;
    if (!current.active) {
      current.active = true;
    }
    current.x = event.clientX;
    current.y = event.clientY;
    if (!current.frame) current.frame = requestAnimationFrame(track);
  }

  function finishMove(event, commit) {
    const current = gesture.current;
    if (!current || (event.pointerId !== undefined && event.pointerId !== current.id)) return;
    gesture.current = null;
    cancelAnimationFrame(current.frame);
    setDrag(null);
    if (event.currentTarget.hasPointerCapture(current.id))
      event.currentTarget.releasePointerCapture(current.id);
    if (commit && current.active) {
      moveColumn(
        current.label,
        destination(viewport.current, { x: event.clientX, y: event.clientY }),
      );
    }
  }

  function moveByKeyboard(event, label) {
    if (event.key === "Escape") {
      finishMove(event, false);
      return;
    }
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!direction) return;
    event.preventDefault();
    moveColumn(label, visible[visible.indexOf(label) + direction]);
  }

  function startPan(event) {
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      event.pointerType !== "mouse" ||
      event.target.closest("button, a, .kanban-column-header")
    )
      return;
    const scroll = event.currentTarget;
    pan.current = { id: event.pointerId, x: event.clientX, left: scroll.scrollLeft };
    scroll.setPointerCapture(event.pointerId);
  }

  function panBoard(event) {
    if (pan.current?.id !== event.pointerId) return;
    event.currentTarget.scrollLeft = pan.current.left + pan.current.x - event.clientX;
  }

  return (
    <>
      <div className="kanban-controls">
        <Menu
          className="kanban-column-menu"
          aria-label={`Колонки канбана${order.length > visible.length ? `, скрыто ${order.length - visible.length}` : ""}`}
          icon={<ColumnIcon name="columns" />}
          items={[
            ...order.map((label) => ({
              label: `${visible.includes(label) ? "Скрыть" : "Показать"} ${labelNames[label]}`,
              icon: <ColumnIcon name={visible.includes(label) ? "hide" : "show"} />,
              onSelect: () => toggleColumn(label),
            })),
            "separator",
            {
              label: "Восстановить порядок по умолчанию",
              onSelect: () => onLayoutChange({ order: labels, hidden: ["done"] }),
            },
          ]}
        />
        <output className="sr-only">{announcement}</output>
      </div>
      <section
        ref={viewport}
        className="kanban-scroll"
        aria-label="Канбан по меткам"
        onPointerDown={startPan}
        onPointerMove={panBoard}
        onLostPointerCapture={(event) => {
          if (pan.current?.id === event.pointerId) pan.current = null;
        }}
      >
        {visible.length ? (
          <div
            className="kanban-board"
            data-reordering={!!drag || undefined}
            style={{
              gridTemplateColumns: visible
                .map((label) => (collapsed.has(label) ? "136px" : "minmax(182px, 1fr)"))
                .join(" "),
              "--kanban-min-width": `${expandedCount * 190 + collapsedCount * 144 - 8}px`,
              "--kanban-max-width": `${expandedCount * 268 + collapsedCount * 144 - 8}px`,
            }}
          >
            {visible.map((label, index) => {
              const items = stages.get(label) ?? [];
              const isCollapsed = collapsed.has(label);
              const from = drag ? visible.indexOf(drag.label) : -1;
              const to = drag?.target ? visible.indexOf(drag.target) : from;
              const shift =
                index === from
                  ? drag.offset
                  : from < index && index <= to
                    ? -drag.step
                    : to <= index && index < from
                      ? drag.step
                      : 0;
              return (
                <section
                  key={label}
                  className="kanban-column"
                  aria-label={labelNames[label]}
                  data-column={label}
                  data-moving={drag?.label === label || undefined}
                  data-collapsed={isCollapsed || undefined}
                  data-task-drop-zone="kanban"
                  style={{ "--column-shift": `${shift}px` }}
                >
                  <header className="kanban-column-header">
                    <h3>
                      <button
                        type="button"
                        className="kanban-column-title"
                        aria-keyshortcuts="ArrowLeft ArrowRight"
                        title="Перетащите колонку или используйте стрелки"
                        onPointerDown={(event) => startMove(event, label)}
                        onPointerMove={updateMove}
                        onPointerUp={(event) => finishMove(event, true)}
                        onPointerCancel={(event) => finishMove(event, false)}
                        onLostPointerCapture={(event) => finishMove(event, false)}
                        onKeyDown={(event) => moveByKeyboard(event, label)}
                      >
                        <Tags labels={[label]} />
                      </button>
                    </h3>
                    <Button
                      size="sm"
                      icon={<ColumnIcon name={isCollapsed ? "show" : "hide"} />}
                      aria-expanded={!isCollapsed}
                      aria-label={`${isCollapsed ? "Развернуть" : "Свернуть"} колонку ${labelNames[label]}`}
                      onClick={() => toggleCollapsed(label)}
                    />
                  </header>
                  {!isCollapsed && (
                    <ul>
                      {items.map(({ product, issue }) => (
                        <li key={`${product.name}/${issue.number}`}>
                          <TaskMenu
                            projectName={product.name}
                            issue={issue}
                            onAsk={onAsk}
                            moveTargets={
                              canMoveTask(product)
                                ? order.filter((stage) => stage !== label)
                                : undefined
                            }
                          >
                            <button
                              type="button"
                              className="kanban-task"
                              aria-haspopup="dialog"
                              onClick={(event) =>
                                onOpen(product.name, issue.number, event.currentTarget)
                              }
                            >
                              <KanbanCardContent projectName={product.name} issue={issue} />
                            </button>
                          </TaskMenu>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        ) : (
          <p className="empty">Все колонки скрыты. Их можно показать в меню «Колонки канбана».</p>
        )}
      </section>
    </>
  );
}
