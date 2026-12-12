import { Button, Glass, Input, Progress, RadioGroup } from "glisse";
import { useState } from "react";
import { GitProviderIcon } from "./GitIcon.jsx";
import { ParticipationSettings } from "./ParticipationSettings.jsx";
import { systemAdminId } from "./participation.js";
import { ProjectForm } from "./WorkspaceViews.jsx";
import { demoAccounts, gitServices } from "./workspace.js";

export function SignIn({ brand, themeControl, configuring, onContinue, onDemo }) {
  return (
    <main className="sign-in">
      <Glass className="sign-in-card">
        <div className="onboarding-top">
          {brand}
          {themeControl}
        </div>
        <h1>{configuring ? "Первичная настройка" : "Вход в рабочее пространство"}</h1>
        <p className="muted">
          {configuring
            ? "Администратор системы может начать настройку со своей учётной записью Keycloak."
            : "Войдите со своей учётной записью Keycloak."}
        </p>
        <div className="actions">
          <Button size="sm" variant="filled" onClick={onContinue}>
            Войти через Keycloak
          </Button>
          <Button size="sm" onClick={onDemo}>
            Войти с демо-данными
          </Button>
        </div>
      </Glass>
    </main>
  );
}

export function KeycloakPreview({
  password,
  themeControl,
  accounts = demoAccounts,
  onComplete,
  onPreview,
  onRegister,
  onCancel,
}) {
  const [error, setError] = useState("");
  const [registering, setRegistering] = useState(false);
  const [selectedId, setSelectedId] = useState(accounts[0].id);
  const selected = accounts.find(({ id }) => id === selectedId) ?? accounts[0];

  function changePassword(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get("password") !== form.get("confirmation")) {
      setError("Пароли не совпадают.");
      return;
    }
    onComplete();
  }

  function register(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = onRegister(form.get("name").trim(), form.get("email").trim());
    if (result.error) {
      setError(result.error);
      return;
    }
    setSelectedId(result.account.id);
    setError("");
    setRegistering(false);
  }

  return (
    <main className="sign-in keycloak-preview">
      <section className="sign-in-card keycloak-card">
        <div className="onboarding-top">
          <span className="provider-name">Keycloak</span>
          {themeControl}
        </div>
        {password ? (
          <>
            <h1>Смена пароля</h1>
            <p className="muted">Введите тестовый пароль для демонстрации.</p>
            <form className="workspace-form" onSubmit={changePassword}>
              <label className="field" htmlFor="keycloak-password">
                Новый пароль
                <Input
                  id="keycloak-password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                />
              </label>
              <label className="field" htmlFor="keycloak-confirmation">
                Повторите пароль
                <Input
                  id="keycloak-confirmation"
                  name="confirmation"
                  type="password"
                  autoComplete="new-password"
                  required
                />
              </label>
              {error && <p role="alert">{error}</p>}
              <div className="actions">
                <Button size="sm" type="submit" variant="filled">
                  Сменить пароль
                </Button>
                <Button size="sm" onClick={onCancel}>
                  Отмена
                </Button>
              </div>
            </form>
          </>
        ) : registering ? (
          <>
            <h1>Регистрация в Keycloak</h1>
            <p className="muted">Используйте вымышленные данные для демонстрации.</p>
            <form className="workspace-form" onSubmit={register}>
              <label className="field" htmlFor="keycloak-register-name">
                Имя сотрудника
                <Input id="keycloak-register-name" name="name" required maxLength={100} />
              </label>
              <label className="field" htmlFor="keycloak-register-email">
                Корпоративная почта
                <Input
                  id="keycloak-register-email"
                  name="email"
                  type="email"
                  required
                  maxLength={150}
                />
              </label>
              {error && <p role="alert">{error}</p>}
              <div className="actions">
                <Button size="sm" type="submit" variant="filled">
                  Зарегистрироваться
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setError("");
                    setRegistering(false);
                  }}
                >
                  Назад
                </Button>
              </div>
            </form>
          </>
        ) : (
          <>
            <h1>Вход в PM Intelligent</h1>
            <p className="muted">Демонстрационная сессия Keycloak</p>
            <RadioGroup
              className="keycloak-accounts"
              aria-label="Демонстрационные аккаунты"
              value={selectedId}
              onValueChange={setSelectedId}
              items={accounts.map(({ id, name, email }) => ({
                value: id,
                label: (
                  <span className="keycloak-identity">
                    <strong>{name}</strong>
                    <span className="muted">
                      {id === systemAdminId ? "Администратор системы" : email}
                    </span>
                  </span>
                ),
              }))}
            />
            <div className="actions">
              <Button size="sm" variant="filled" onClick={() => onComplete(selected)}>
                Продолжить
              </Button>
              <Button size="sm" onClick={() => onComplete(selected, true)}>
                Открыть демо-данные
              </Button>
              {selected.id === systemAdminId && (
                <Button size="sm" onClick={() => onPreview(selected)}>
                  Пройти первичную настройку
                </Button>
              )}
              <Button size="sm" onClick={() => setRegistering(true)}>
                Зарегистрироваться
              </Button>
              <Button size="sm" onClick={onCancel}>
                Назад
              </Button>
            </div>
          </>
        )}
      </section>
    </main>
  );
}

const employeeAccessSteps = [
  { label: "Вход" },
  { label: "Назначение роли" },
  { label: "Рабочее пространство" },
];

export function EmployeeAccessScreen({
  brand,
  themeControl,
  account,
  inactive,
  configuring,
  onSignOut,
}) {
  if (!inactive && !configuring) {
    return (
      <main className="sign-in onboarding">
        <Glass className="content-card onboarding-card">
          <div className="onboarding-top">
            {brand}
            {themeControl}
          </div>
          <OnboardingProgress title="Ваш первый вход" steps={employeeAccessSteps} currentStep={1} />
          <h1>Ожидается назначение роли</h1>
          <dl className="properties connection-properties">
            <div>
              <dt>Ваша почта</dt>
              <dd>{account.email}</dd>
            </div>
          </dl>
          <p>Попросите администратора PM Intelligent назначить роль для этой почты.</p>
          <p className="muted connection-note">
            Рабочее пространство откроется автоматически, когда вам назначат роль и администратор
            завершит настройку.
          </p>
          <div className="actions onboarding-actions">
            <Button onClick={onSignOut}>Вернуться ко входу</Button>
          </div>
        </Glass>
      </main>
    );
  }

  return (
    <main className="sign-in">
      <Glass className="sign-in-card">
        <div className="onboarding-top">{brand}</div>
        <h1>{inactive ? "Учётная запись неактивна" : "Сервис настраивается"}</h1>
        <p className="muted">
          {inactive
            ? "Обратитесь к администратору системы, чтобы получить доступ."
            : "Рабочее пространство откроется после завершения первичной настройки."}
        </p>
      </Glass>
    </main>
  );
}

const setupSteps = [
  { label: "Интеграция", title: "Подключите GitHub или GitLab" },
  { label: "Первый проект", title: "Создайте первый проект" },
  { label: "Роли", title: "Настройте роли" },
  { label: "Запуск", title: "Всё готово к работе" },
];

function OnboardingProgress({ title, steps, currentStep }) {
  return (
    <div className="onboarding-progress">
      <p>
        {title} · Шаг {currentStep + 1} из {steps.length}
      </p>
      <Progress value={currentStep} max={steps.length} aria-label="Пройденные этапы" />
      <ol className="onboarding-steps">
        {steps.map(({ label }, index) => (
          <li
            key={label}
            aria-current={index === currentStep ? "step" : undefined}
            data-completed={index < currentStep || undefined}
          >
            <span aria-hidden="true">{index < currentStep ? "✓" : index + 1}</span> {label}
          </li>
        ))}
      </ol>
    </div>
  );
}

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
      <Glass className="content-card onboarding-card">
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
      </Glass>
    </main>
  );
}

export function AccountSettings({ account, onChange, onSignOut, onPassword, passwordChanged }) {
  const [name, setName] = useState(account.name);

  return (
    <Glass className="content-card settings-card">
      <h2>Профиль</h2>
      <form
        className="workspace-form"
        onSubmit={(event) => {
          event.preventDefault();
          onChange({ ...account, name: name.trim() });
        }}
      >
        <label className="field" htmlFor="account-name">
          Отображаемое имя
          <Input
            id="account-name"
            required
            pattern={".*\\S.*"}
            value={name}
            onValueChange={setName}
          />
        </label>
        <dl className="properties connection-properties">
          <div>
            <dt>Почта</dt>
            <dd>{account.email}</dd>
          </div>
        </dl>
        <div className="actions">
          <Button
            size="sm"
            type="submit"
            variant="filled"
            disabled={!name.trim() || name.trim() === account.name}
          >
            Сохранить
          </Button>
        </div>
      </form>
      <section className="account-security">
        <h3>Безопасность</h3>
        <p className="muted">Пароль аккаунта управляется через Keycloak.</p>
        <div className="actions">
          <Button size="sm" onClick={onPassword}>
            Сменить пароль
          </Button>
          <Button size="sm" onClick={onSignOut}>
            Выйти из аккаунта
          </Button>
        </div>
        {passwordChanged && (
          <output className="account-result">Смена тестового пароля завершена.</output>
        )}
      </section>
    </Glass>
  );
}

export function Integrations({ connections, projects, onConnect }) {
  const [configuring, setConfiguring] = useState(null);
  const connection = connections[configuring];

  function connect(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onConnect(configuring, {
      account: form.get("account").trim(),
      checked: "Только что",
    });
    setConfiguring(null);
  }

  return (
    <>
      <p className="integration-intro muted">
        Подключите аккаунт GitHub или GitLab, чтобы импортировать задачи из его репозиториев.
        Проекты одного сервиса используют это подключение.
      </p>
      <div className="project-cards integrations-grid">
        {Object.keys(gitServices).map((service) => {
          const current = connections[service];
          const repositories = projects.filter(({ tracker }) => tracker === service);
          return (
            <Glass key={service} className="content-card settings-card">
              <div className="project-card-top">
                <h2 className="git-reference">
                  <GitProviderIcon provider={service} />
                  {service}
                </h2>
                <span className={current ? "issue-status" : "role-tag"}>
                  {current ? "Подключён" : "Ожидает подключения"}
                </span>
              </div>
              {current && (
                <dl className="properties connection-properties">
                  <div>
                    <dt>Аккаунт</dt>
                    <dd>{current.account}</dd>
                  </div>
                  <div>
                    <dt>Токен</dt>
                    <dd>Настроен</dd>
                  </div>
                  <div>
                    <dt>Проверено</dt>
                    <dd>{current.checked}</dd>
                  </div>
                  <div>
                    <dt>Проекты</dt>
                    <dd>{repositories.map(({ name }) => name).join(", ") || "Пока нет"}</dd>
                  </div>
                </dl>
              )}
              {configuring === service ? (
                <form className="workspace-form" onSubmit={connect}>
                  <label className="field" htmlFor="git-account">
                    Аккаунт или организация
                    <Input
                      id="git-account"
                      name="account"
                      required
                      pattern={".*\\S.*"}
                      defaultValue={connection?.account}
                    />
                  </label>
                  <label className="field" htmlFor="new-token">
                    {current ? "Новый персональный токен" : "Персональный токен"}
                    <Input
                      id="new-token"
                      type="password"
                      autoComplete="off"
                      required
                      pattern={".*\\S.*"}
                      placeholder={`Введите токен ${service}`}
                    />
                  </label>
                  <p className="muted">Для демонстрации подойдёт вымышленный токен.</p>
                  <div className="actions">
                    <Button size="sm" type="submit" variant="filled">
                      {current ? "Заменить токен" : "Подключить"}
                    </Button>
                    <Button size="sm" onClick={() => setConfiguring(null)}>
                      Отмена
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="actions">
                  <Button
                    size="sm"
                    variant={current ? "glass" : "filled"}
                    onClick={() => setConfiguring(service)}
                  >
                    {current ? `Обновить токен ${service}` : `Подключить ${service}`}
                  </Button>
                </div>
              )}
            </Glass>
          );
        })}
      </div>
    </>
  );
}
