import { Button, Checkbox, Input, SegmentedControl } from "glisse";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { productErrorMessage } from "../../../entities/product";
import {
  editIssue,
  getIssueEditOptions,
  type IssueDetail,
  type IssueEditConflict,
  type IssueEditOptions,
  type IssueState,
} from "../../../shared/api";

const stateLabels = { open: "Открыта", closed: "Закрыта" } satisfies Record<IssueState, string>;
const selectionFields = { labels: "Метки", assignees: "Исполнители" };
const selectionKeys = ["labels", "assignees"] as const;
type Tracker = "GitHub" | "GitLab";

const exactName = (value: string) => value;
const lowercaseName = (value: string) => value.toLowerCase();

function issueFields(issue: IssueDetail) {
  return {
    title: issue.title,
    description: issue.description ?? "",
    state: issue.state,
    labels: issue.labels ?? [],
    assignees: issue.assignees ?? [],
  };
}

const sameValue = <T,>(left: T, right: T) => left === right;

function sameSelection(left: string[], right: string[], nameKey = lowercaseName) {
  const selected = new Set(left.map(nameKey));
  return left.length === right.length && right.every((value) => selected.has(nameKey(value)));
}

function fieldChange<T>(original: T, value: T, equal = sameValue<T>) {
  return equal(original, value) ? undefined : { original, value };
}

function resolveField<T>(
  choice: FormDataEntryValue | null,
  base: T,
  draft: T,
  current: T,
  equal = sameValue<T>,
) {
  return choice === "current" || equal(base, draft) ? current : draft;
}

function mergeConfirmedEdit(
  original: IssueDetail,
  draft: ReturnType<typeof issueFields>,
  current: IssueDetail,
  sameLabels: (left: string[], right: string[]) => boolean,
  tracker: Tracker,
) {
  const confirmed = issueFields(current);
  const title = tracker === "GitLab" ? draft.title.trim() : draft.title;
  const description =
    tracker === "GitLab" ? draft.description.replaceAll("\r", "").trimEnd() : draft.description;
  return {
    ...original,
    title: confirmed.title === title ? current.title : original.title,
    description: confirmed.description === description ? current.description : original.description,
    state: confirmed.state === draft.state ? current.state : original.state,
    labels: sameLabels(confirmed.labels, draft.labels) ? current.labels : original.labels,
    assignees: sameSelection(confirmed.assignees, draft.assignees)
      ? current.assignees
      : original.assignees,
  };
}

export default function IssueEditor({
  id,
  issue,
  tracker,
  onClose,
}: {
  id: string;
  issue: IssueDetail;
  tracker: Tracker;
  onClose: (issue: IssueDetail, saved: boolean) => void;
}) {
  const [baseIssue, setBaseIssue] = useState(issue);
  const [draft, setDraft] = useState(() => issueFields(issue));
  const [conflict, setConflict] = useState<IssueEditConflict>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [options, setOptions] = useState<IssueEditOptions>();
  const [optionsError, setOptionsError] = useState("");
  const [optionsAttempt, setOptionsAttempt] = useState(0);
  const titleId = useId();
  const descriptionId = useId();
  const titleField = useRef<HTMLInputElement>(null);
  const conflictHeading = useRef<HTMLHeadingElement>(null);
  const latestIssue = useRef(issue);
  const base = issueFields(baseIssue);
  const labelKey = tracker === "GitLab" ? exactName : lowercaseName;
  const sameLabels = (left: string[], right: string[]) => sameSelection(left, right, labelKey);

  useEffect(() => {
    titleField.current?.focus();
  }, []);

  useEffect(() => {
    if (conflict) conflictHeading.current?.focus();
  }, [conflict]);

  useEffect(() => {
    const controller = new AbortController();
    const fallback = "Не удалось загрузить доступные метки и исполнителей.";
    getIssueEditOptions(id, { signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted) return;
        if (response.status === 200) setOptions(response.data);
        else setOptionsError(productErrorMessage(response, fallback));
      })
      .catch(() => {
        if (!controller.signal.aborted) setOptionsError(fallback);
      });
    return () => controller.abort();
  }, [id, optionsAttempt]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    let original = base;
    let values = draft;
    if (conflict) {
      const choices = new FormData(event.currentTarget);
      original = issueFields(conflict.current);
      values = {
        title: resolveField(choices.get("title"), base.title, draft.title, original.title),
        description: resolveField(
          choices.get("description"),
          base.description,
          draft.description,
          original.description,
        ),
        state: resolveField(choices.get("state"), base.state, draft.state, original.state),
        labels: resolveField(
          choices.get("labels"),
          base.labels,
          draft.labels,
          original.labels,
          sameLabels,
        ),
        assignees: resolveField(
          choices.get("assignees"),
          base.assignees,
          draft.assignees,
          original.assignees,
          sameSelection,
        ),
      };
      setBaseIssue(conflict.current);
      setDraft(values);
      setConflict(undefined);
    }

    const title = fieldChange(original.title, values.title);
    const description = fieldChange(original.description, values.description);
    const state = fieldChange(original.state, values.state);
    const labels = fieldChange(original.labels, values.labels, sameLabels);
    const assignees = fieldChange(original.assignees, values.assignees, sameSelection);
    if (!title && !description && !state && !labels && !assignees) {
      onClose(latestIssue.current, false);
      return;
    }
    if (title && !title.value.trim()) {
      setError("Введите заголовок задачи.");
      titleField.current?.focus();
      return;
    }

    setError("");
    setSaving(true);
    const fallback = "Не удалось сохранить задачу.";
    try {
      const response = await editIssue(id, issue.number, {
        title,
        description,
        state,
        labels,
        assignees,
      });
      if (response.status === 200) onClose(response.data, true);
      else if (response.status === 409 && response.data.code === "issueEditConflict") {
        latestIssue.current = response.data.current;
        setConflict(response.data);
      } else if (response.status === 403) {
        setError("У вас нет прав редактировать эту задачу.");
      } else if (response.status === 422) {
        if (response.data.current) {
          latestIssue.current = response.data.current;
          setBaseIssue(
            mergeConfirmedEdit(
              conflict?.current ?? baseIssue,
              values,
              response.data.current,
              sameLabels,
              tracker,
            ),
          );
        }
        if (response.data.descriptionContainsQuickActions) {
          setError("Оформите строки с командами GitLab как код внутри строки.");
        } else {
          setError(
            response.data.code === "issueEditingUnavailable"
              ? "Редактирование задач недоступно для этого подключения."
              : `${tracker} не подтвердил все изменения. Проверьте значения полей и права токена.`,
          );
        }
      } else setError(productErrorMessage(response, fallback));
    } catch {
      setError(fallback);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="issue-editor" onSubmit={(event) => void save(event)}>
      {conflict ? (
        <>
          <h4 ref={conflictHeading} tabIndex={-1}>
            Задача изменилась в {tracker}
          </h4>
          <p>Выберите, какую версию сохранить для каждого изменившегося поля.</p>
          {conflict.titleChanged && (
            <ConflictField
              name="title"
              tracker={tracker}
              label="Заголовок"
              current={conflict.current.title}
              draft={draft.title}
            />
          )}
          {conflict.descriptionChanged && (
            <ConflictField
              name="description"
              tracker={tracker}
              label="Описание"
              current={conflict.current.description ?? ""}
              draft={draft.description}
            />
          )}
          {conflict.stateChanged && (
            <ConflictField
              name="state"
              tracker={tracker}
              label="Состояние"
              current={stateLabels[conflict.current.state]}
              draft={stateLabels[draft.state]}
            />
          )}
          {selectionKeys.map(
            (key) =>
              conflict[`${key}Changed`] && (
                <ConflictField
                  key={key}
                  name={key}
                  tracker={tracker}
                  label={selectionFields[key]}
                  current={conflict.current[key] ?? []}
                  draft={draft[key]}
                />
              ),
          )}
        </>
      ) : (
        <>
          <label htmlFor={titleId}>Заголовок</label>
          <Input
            id={titleId}
            ref={titleField}
            value={draft.title}
            required
            disabled={saving}
            onValueChange={(title) => setDraft((value) => ({ ...value, title }))}
          />
          <label htmlFor={descriptionId}>Описание</label>
          <textarea
            id={descriptionId}
            value={draft.description}
            rows={6}
            disabled={saving}
            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          />
          <SegmentedControl
            aria-label="Состояние задачи"
            items={[
              { value: "open", label: stateLabels.open },
              { value: "closed", label: stateLabels.closed },
            ]}
            value={draft.state}
            inert={saving}
            onValueChange={(state) => {
              if (state === "open" || state === "closed")
                setDraft((value) => ({ ...value, state }));
            }}
          />
          {options ? (
            selectionKeys.map((key) => (
              <IssueSelection
                key={key}
                label={selectionFields[key]}
                nameKey={key === "labels" ? labelKey : lowercaseName}
                options={options[key]}
                original={base[key]}
                selected={draft[key]}
                disabled={saving}
                onChange={(selected) => setDraft((value) => ({ ...value, [key]: selected }))}
              />
            ))
          ) : optionsError ? (
            <div className="access-controls">
              <output>{optionsError}</output>
              <Button
                type="button"
                disabled={saving}
                onClick={() => {
                  setOptionsError("");
                  setOptionsAttempt((attempt) => attempt + 1);
                }}
              >
                Повторить загрузку
              </Button>
            </div>
          ) : (
            <output>Загружаем метки и исполнителей…</output>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="access-controls">
        <Button type="submit" variant="filled" loading={saving}>
          {conflict ? "Сохранить выбранное" : "Сохранить"}
        </Button>
        <Button type="button" disabled={saving} onClick={() => onClose(latestIssue.current, false)}>
          Отмена
        </Button>
      </div>
    </form>
  );
}

function IssueSelection({
  label,
  nameKey,
  options,
  original,
  selected,
  disabled,
  onChange,
}: {
  label: string;
  nameKey: (value: string) => string;
  options: string[];
  original: string[];
  selected: string[];
  disabled: boolean;
  onChange: (selected: string[]) => void;
}) {
  const selectedByName = new Set(selected.map(nameKey));
  const choices = [
    ...new Map(
      [...options, ...original, ...selected].map((value) => [nameKey(value), value]),
    ).values(),
  ];
  return (
    <fieldset className="issue-selection" disabled={disabled}>
      <legend>{label}</legend>
      {choices.length === 0 && <p>Нет доступных вариантов.</p>}
      {choices.map((value) => (
        <label key={value} className="issue-option">
          <Checkbox
            disabled={disabled}
            checked={selectedByName.has(nameKey(value))}
            onCheckedChange={(checked) =>
              onChange(
                checked
                  ? [...selected, value]
                  : selected.filter((item) => nameKey(item) !== nameKey(value)),
              )
            }
          />
          {value}
        </label>
      ))}
    </fieldset>
  );
}

function ConflictField({
  name,
  tracker,
  label,
  current,
  draft,
}: {
  name: string;
  tracker: Tracker;
  label: string;
  current: string | string[];
  draft: string | string[];
}) {
  const currentId = useId();
  const draftId = useId();
  return (
    <fieldset>
      <legend>{label}</legend>
      <label>
        <input type="radio" name={name} value="current" aria-describedby={currentId} required />{" "}
        Версия из {tracker}
      </label>
      <ConflictValue id={currentId} value={current} />
      <label>
        <input type="radio" name={name} value="draft" aria-describedby={draftId} required /> Мой
        черновик
      </label>
      <ConflictValue id={draftId} value={draft} />
    </fieldset>
  );
}

function ConflictValue({ id, value }: { id: string; value: string | string[] }) {
  return Array.isArray(value) && value.length ? (
    <ul id={id}>
      {value.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  ) : (
    <p id={id} className="issue-description">
      {typeof value === "string" && value ? value : "Пусто"}
    </p>
  );
}
