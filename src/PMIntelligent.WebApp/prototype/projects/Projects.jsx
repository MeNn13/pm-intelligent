import { Modal } from "glisse";
import { Panel } from "../layout/Panel.jsx";
import { ContextMenu } from "../action/index.js";
import { ProjectForm } from "./ProjectForm.jsx";
import { GitIcon, GitProviderIcon } from "../layout/GitIcon.jsx";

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
            <Panel className="content-card project-card">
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
            </Panel>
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
