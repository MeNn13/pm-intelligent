import { Button, Input } from "glisse";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { productErrorMessage } from "../../../entities/product";
import { editIssue, type IssueDetail, type IssueEditConflict } from "../../../shared/api";

type IssueText = { title: string; description: string };

function issueText(issue: IssueDetail): IssueText {
  return { title: issue.title, description: issue.description ?? "" };
}

function fieldChange(original: string, value: string) {
  return value === original ? undefined : { original, value };
}

export default function IssueEditor({
  id,
  issue,
  onClose,
}: {
  id: string;
  issue: IssueDetail;
  onClose: (issue: IssueDetail, saved: boolean) => void;
}) {
  const [baseIssue, setBaseIssue] = useState(issue);
  const [draft, setDraft] = useState(() => issueText(issue));
  const [conflict, setConflict] = useState<IssueEditConflict>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const titleId = useId();
  const descriptionId = useId();
  const titleField = useRef<HTMLInputElement>(null);
  const conflictHeading = useRef<HTMLHeadingElement>(null);
  const base = issueText(baseIssue);

  useEffect(() => {
    titleField.current?.focus();
  }, []);

  useEffect(() => {
    if (conflict) conflictHeading.current?.focus();
  }, [conflict]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    let original = base;
    let values = draft;
    if (conflict) {
      const choices = new FormData(event.currentTarget);
      original = issueText(conflict.current);
      values = {
        title:
          choices.get("title") === "github" || draft.title === base.title
            ? original.title
            : draft.title,
        description:
          choices.get("description") === "github" || draft.description === base.description
            ? original.description
            : draft.description,
      };
      setBaseIssue(conflict.current);
      setDraft(values);
      setConflict(undefined);
    }

    const title = fieldChange(original.title, values.title);
    const description = fieldChange(original.description, values.description);
    if (!title && !description) {
      onClose(conflict?.current ?? baseIssue, false);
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
      const response = await editIssue(id, issue.number, { title, description });
      if (response.status === 200) onClose(response.data, true);
      else if (response.status === 409 && response.data.code === "issueEditConflict") {
        setConflict(response.data);
      } else if (response.status === 403) {
        setError("У вас нет прав редактировать эту задачу.");
      } else if (response.status === 422) {
        setError(
          response.data.code === "issueEditingUnavailable"
            ? "Редактирование задач доступно для продуктов с подключением к GitHub."
            : "GitHub отклонил изменения. Проверьте заголовок и описание.",
        );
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
            Задача изменилась в GitHub
          </h4>
          <p>Выберите, какую версию сохранить для каждого изменившегося поля.</p>
          {conflict.titleChanged && (
            <ConflictField
              name="title"
              label="Заголовок"
              current={conflict.current.title}
              draft={draft.title}
            />
          )}
          {conflict.descriptionChanged && (
            <ConflictField
              name="description"
              label="Описание"
              current={conflict.current.description ?? ""}
              draft={draft.description}
            />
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
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="access-controls">
        <Button type="submit" variant="filled" loading={saving}>
          {conflict ? "Сохранить выбранное" : "Сохранить"}
        </Button>
        <Button
          type="button"
          disabled={saving}
          onClick={() => onClose(conflict?.current ?? baseIssue, false)}
        >
          Отмена
        </Button>
      </div>
    </form>
  );
}

function ConflictField({
  name,
  label,
  current,
  draft,
}: {
  name: string;
  label: string;
  current: string;
  draft: string;
}) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <label>
        <input type="radio" name={name} value="github" required /> Версия из GitHub
      </label>
      <p className="issue-description">{current || "Пусто"}</p>
      <label>
        <input type="radio" name={name} value="draft" required /> Мой черновик
      </label>
      <p className="issue-description">{draft || "Пусто"}</p>
    </fieldset>
  );
}
