import { Button, Menu } from "glisse";
import { useEffect, useRef, useState } from "react";
import { GitIcon } from "./GitIcon.jsx";
import { Avatar, Tags, TaskMenu } from "./TaskControls.jsx";
import { labelNames, labels } from "./workspace.js";

const columnIcons = {
  handle: "M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01",
  hide: "m14 6-6 6 6 6",
  show: "m10 6 6 6-6 6",
  columns: "M3 5h18v14H3zM9 5v14m6-14v14",
};

function ColumnIcon({ name }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "handle" ? 3 : 1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={columnIcons[name]} />
    </svg>
  );
}

export function Kanban({ entries, onOpen, onAsk, layout, onLayoutChange }) {
  const stages = Map.groupBy(entries, ({ issue }) => issue.labels[0]);
  const order = [...new Set([...(layout?.order ?? []), ...labels])].filter((label) =>
    labels.includes(label),
  );
  const hidden = (layout?.hidden ?? []).filter((label) => labels.includes(label));
  const visible = order.filter((label) => !hidden.includes(label));
  const viewport = useRef(null);
  const gesture = useRef(null);
  const [drag, setDrag] = useState(null);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => () => cancelAnimationFrame(gesture.current?.frame), []);

  function toggleColumn(label) {
    const show = hidden.includes(label);
    onLayoutChange({
      order,
      hidden: show ? hidden.filter((item) => item !== label) : [...hidden, label],
    });
    setAnnouncement(`Колонка ${labelNames[label]} ${show ? "показана" : "скрыта"}`);
  }

  function moveColumn(label, target) {
    if (!target || target === label) return;
    const nextVisible = visible.filter((item) => item !== label);
    const position = visible.indexOf(target);
    nextVisible.splice(position, 0, label);
    let index = 0;
    onLayoutChange({
      order: order.map((item) => (hidden.includes(item) ? item : nextVisible[index++])),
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
      const { left, width } = column.getBoundingClientRect();
      const distance = Math.abs(x - (left + width / 2));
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
    if (current.target !== target) {
      current.target = target;
      setDrag({ label: current.label, target });
    }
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
      setDrag({ label: current.label, target: null });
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

  return (
    <>
      <div className="kanban-controls">
        <Menu
          className="kanban-column-menu"
          aria-label={`Колонки канбана${hidden.length ? `, скрыто ${hidden.length}` : ""}`}
          icon={<ColumnIcon name="columns" />}
          items={order.map((label) => ({
            label: `${hidden.includes(label) ? "Показать" : "Скрыть"} ${labelNames[label]}`,
            icon: <ColumnIcon name={hidden.includes(label) ? "show" : "hide"} />,
            onSelect: () => toggleColumn(label),
          }))}
        />
        <output className="sr-only">{announcement}</output>
      </div>
      <section ref={viewport} className="kanban-scroll" aria-label="Канбан по меткам">
        {visible.length ? (
          <div className="kanban-board" style={{ "--kanban-columns": visible.length }}>
            {visible.map((label, index) => {
              const items = stages.get(label) ?? [];
              const insert =
                drag?.target === label && drag.label !== label
                  ? visible.indexOf(drag.label) < index
                    ? "after"
                    : "before"
                  : undefined;
              return (
                <section
                  key={label}
                  className="kanban-column"
                  aria-label={labelNames[label]}
                  data-column={label}
                  data-moving={drag?.label === label || undefined}
                  data-insert={insert}
                >
                  <header className="kanban-column-header">
                    <Button
                      size="sm"
                      className="kanban-column-handle"
                      icon={<ColumnIcon name="handle" />}
                      aria-label={`Переместить колонку ${labelNames[label]}`}
                      title="Перетащите колонку или используйте стрелки"
                      onPointerDown={(event) => startMove(event, label)}
                      onPointerMove={updateMove}
                      onPointerUp={(event) => finishMove(event, true)}
                      onPointerCancel={(event) => finishMove(event, false)}
                      onLostPointerCapture={(event) => finishMove(event, false)}
                      onKeyDown={(event) => moveByKeyboard(event, label)}
                    />
                    <h3>
                      <Tags labels={[label]} />
                      <small>{items.length}</small>
                    </h3>
                    <Button
                      size="sm"
                      icon={<ColumnIcon name="hide" />}
                      aria-label={`Скрыть колонку ${labelNames[label]}`}
                      title={`Скрыть ${labelNames[label]}`}
                      onClick={() => toggleColumn(label)}
                    />
                  </header>
                  <ul>
                    {items.map(({ product, issue }) => (
                      <li key={`${product.name}/${issue.number}`}>
                        <TaskMenu projectName={product.name} issue={issue} onAsk={onAsk}>
                          <button
                            type="button"
                            className="kanban-task"
                            aria-haspopup="dialog"
                            onClick={(event) =>
                              onOpen(product.name, issue.number, event.currentTarget)
                            }
                          >
                            <strong className="git-reference">
                              <GitIcon state={issue.state} />
                              {issue.title}
                            </strong>
                            <span className="kanban-task-meta">
                              <span>
                                {product.name} · #{issue.number}
                              </span>
                              {issue.assignees[0] && <Avatar name={issue.assignees[0]} />}
                            </span>
                          </button>
                        </TaskMenu>
                      </li>
                    ))}
                  </ul>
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
