import { useEffect, useRef, useState } from "react";
import { Glass, ScrollArea, ToolbarTitle } from "glisse";
import { Button, Checkbox, Combobox, Input, Toolbar } from "../action/index.js";
import { GitIcon } from "../layout/GitIcon.jsx";
import { labels, labelNames, assignees, colors, developmentPeriod } from "../data/workspace.js";
import { ScrollFade } from "../layout/ScrollFade.jsx";
import { Icon } from "../layout/Icon.jsx";

function AssigneePicker({ selected, onChange }) {
  const names = selected.join(", ");
  return (
    <div className="field">
      <label htmlFor="edit-assignees">Исполнители</label>
      <Combobox
        id="edit-assignees"
        className={`issue-label-picker ${selected.length ? "violet" : "slate"}`}
        icon={<Icon name="person" />}
        value={null}
        inputValue={names}
        title={names || undefined}
        placeholder="Выбрать исполнителей"
        readOnly
        items={[...new Set([...assignees, ...selected])].map((name) => ({ value: name }))}
        onValueChange={(name) => {
          if (!name) return;
          onChange(
            selected.includes(name)
              ? selected.filter((item) => item !== name)
              : [...selected, name],
          );
        }}
      />
    </div>
  );
}

export function IssueEditor({ issue, businessEligible, onSave, onCancel }) {
  const titleField = useRef(null);
  const period = developmentPeriod(issue.schedule);
  const [draft, setDraft] = useState(() => ({
    title: issue.title,
    description: issue.description,
    label: issue.labels[0],
    assignees: issue.assignees,
    business: !!issue.business,
    start: period?.start ?? "",
    end: period?.end ?? "",
  }));
  const title = draft.title.trim();
  const changes = {};
  if (title !== issue.title) changes.title = title;
  if (draft.description !== issue.description) changes.description = draft.description;
  if (draft.label !== issue.labels[0]) changes.labels = [draft.label];
  if (
    draft.assignees.length !== issue.assignees.length ||
    draft.assignees.some((name) => !issue.assignees.includes(name))
  ) {
    changes.assignees = draft.assignees;
  }
  if (businessEligible && draft.business !== !!issue.business) changes.business = draft.business;
  if (draft.start !== (period?.start ?? "") || draft.end !== (period?.end ?? "")) {
    changes.schedule = {
      blockedBy: issue.schedule?.blockedBy,
      start: draft.start || null,
      end: draft.end || null,
    };
  }
  const completePeriod = !!draft.start === !!draft.end;
  const validPeriod = completePeriod && (!draft.start || draft.start <= draft.end);
  const canSave = !!title && validPeriod && Object.keys(changes).length > 0;
  useEffect(() => titleField.current.focus({ preventScroll: true }), []);

  function updateDraft(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function submit(event) {
    event.preventDefault();
    if (!canSave) return;
    onSave(changes);
  }

  return (
    <div className="issue-editor">
      <ScrollFade className="editor-top-fade" />
      <Toolbar
        className="editor-toolbar"
        aria-label="Редактирование задачи"
        items={[
          <ToolbarTitle
            key="title"
            title="Редактирование задачи"
            subtitle={
              <span className="git-reference">
                <GitIcon state={issue.state} />#{issue.number}
              </span>
            }
          />,
        ]}
      />
      <ScrollArea bar={48} foot={48} aria-label="Поля задачи" tabIndex={0}>
        <form id="issue-editor" className="editor" onSubmit={submit}>
          <label className="field" htmlFor="edit-title">
            Заголовок
            <Input
              ref={titleField}
              id="edit-title"
              value={draft.title}
              onValueChange={(value) => updateDraft("title", value)}
              required
              pattern={".*\\S.*"}
            />
          </label>
          <div className="editor-metadata">
            <label className="field" htmlFor="edit-label">
              Метка Git
              <Combobox
                className={`issue-label-picker ${colors[draft.label] ?? "slate"}`}
                id="edit-label"
                readOnly
                icon={<GitIcon kind="tag" />}
                value={draft.label}
                onValueChange={(value) => updateDraft("label", value ?? issue.labels[0])}
                items={labels.map((value) => ({ value, label: labelNames[value] }))}
              />
            </label>
            <AssigneePicker
              selected={draft.assignees}
              onChange={(value) => updateDraft("assignees", value)}
            />
          </div>
          <fieldset className="editor-period">
            <legend>Период разработки</legend>
            <div className="editor-metadata">
              <label className="field" htmlFor="edit-period-start">
                Начало
                <Input
                  id="edit-period-start"
                  type="date"
                  max={draft.end || undefined}
                  value={draft.start}
                  onValueChange={(value) => updateDraft("start", value)}
                />
              </label>
              <label className="field" htmlFor="edit-period-end">
                Окончание
                <Input
                  id="edit-period-end"
                  type="date"
                  min={draft.start || undefined}
                  value={draft.end}
                  onValueChange={(value) => updateDraft("end", value)}
                />
              </label>
            </div>
            {!validPeriod && (
              <output className="muted">
                {completePeriod
                  ? "Окончание должно быть не раньше начала."
                  : "Укажите обе даты или очистите оба поля."}
              </output>
            )}
          </fieldset>
          {businessEligible && (
            <label className="permission-option" htmlFor="edit-business">
              <Checkbox
                id="edit-business"
                checked={draft.business}
                onCheckedChange={(value) => updateDraft("business", value)}
              />
              Для бизнеса
            </label>
          )}
          <label className="field" htmlFor="edit-description">
            Описание
            <Glass variant="clear" className="description-field">
              <textarea
                id="edit-description"
                rows={5}
                value={draft.description}
                onChange={(event) => updateDraft("description", event.target.value)}
              />
            </Glass>
          </label>
        </form>
      </ScrollArea>
      <Toolbar
        className="editor-toolbar editor-footer"
        aria-label="Действия редактора"
        items={[
          "spacer",
          <Button key="cancel" size="sm" onClick={onCancel}>
            Отмена
          </Button>,
          <Button
            key="save"
            size="sm"
            type="submit"
            form="issue-editor"
            variant="filled"
            disabled={!canSave}
          >
            Сохранить
          </Button>,
        ]}
      />
    </div>
  );
}
