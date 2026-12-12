import { useEffect, useRef, useState } from "react";
import { Button, Combobox, Input } from "../action/index.js";
import { gitServices, products as demoProducts } from "../data/workspace.js";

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
