import { Panel } from "../layout/Panel.jsx";
import { Button } from "../action/index.js";
import { OnboardingProgress } from "./OnboardingProgress.jsx";
import { Integrations } from "../projects/Integrations.jsx";
import { ProjectForm } from "../projects/ProjectForm.jsx";
import { ParticipationSettings } from "../participation/ParticipationSettings.jsx";

const setupSteps = [
  { label: "Интеграция", title: "Подключите GitHub или GitLab" },
  { label: "Первый проект", title: "Создайте первый проект" },
  { label: "Роли", title: "Настройте роли" },
  { label: "Запуск", title: "Всё готово к работе" },
];

export function Onboarding({
  brand,
  themeControl,
  data,
  onChange,
  onCreateProduct,
  onSaveIntegration,
  onManageParticipation,
  onSignOut,
  demoIcon,
}) {
  const { setupStep = 0, connections, projects, productDraft } = data;
  const project = projects[0];
  const setStep = (step) => onChange((current) => ({ ...current, setupStep: step }));

  return (
    <main className="sign-in onboarding">
      <Panel className="content-card onboarding-card">
        <div className="onboarding-top">
          {brand}
          <div className="workspace-actions">
            {themeControl}
            <Button size="sm" onClick={onSignOut}>
              Выйти
            </Button>
          </div>
        </div>
        <OnboardingProgress
          title="Первичная настройка"
          steps={setupSteps}
          currentStep={setupStep}
        />
        <h1>{setupSteps[setupStep].title}</h1>
        {setupStep === 0 && (
          <>
            <Integrations
              connections={connections}
              projects={projects}
              onConnect={onSaveIntegration}
            />
            <div className="actions onboarding-actions">
              <Button
                variant="filled"
                disabled={!Object.keys(connections).length}
                onClick={() => setStep(1)}
              >
                Продолжить
              </Button>
            </div>
          </>
        )}
        {setupStep === 1 && (
          <ProjectForm
            projects={projects.slice(1)}
            connections={connections}
            initialProject={project}
            savedDraft={productDraft}
            onDraftChange={(draft) => onChange((current) => ({ ...current, productDraft: draft }))}
            demoIcon={demoIcon}
            submitLabel={project ? "Продолжить" : "Создать проект"}
            cancelLabel="Назад"
            onCancel={() => setStep(0)}
            onCreate={onCreateProduct}
          />
        )}
        {setupStep === 2 && (
          <>
            <ParticipationSettings workspace={data} onAction={onManageParticipation} />
            <div className="actions onboarding-actions">
              <Button onClick={() => setStep(1)}>Назад</Button>
              <Button variant="filled" onClick={() => setStep(3)}>
                {data.roles.length ? "Продолжить" : "Пропустить роли"}
              </Button>
            </div>
          </>
        )}
        {setupStep === 3 && (
          <>
            {project && (
              <dl className="properties connection-properties">
                <div>
                  <dt>Проект</dt>
                  <dd>{project.name}</dd>
                </div>
                <div>
                  <dt>Репозиторий</dt>
                  <dd>
                    {project.tracker} · {project.repository}
                  </dd>
                </div>
                <div>
                  <dt>Импортировано задач</dt>
                  <dd>{project.issues.length}</dd>
                </div>
              </dl>
            )}
            <div className="actions onboarding-actions">
              <Button onClick={() => setStep(2)}>Назад</Button>
              <Button
                variant="filled"
                onClick={() => onChange((current) => ({ ...current, ready: true }))}
              >
                Открыть задачи
              </Button>
            </div>
          </>
        )}
      </Panel>
    </main>
  );
}
