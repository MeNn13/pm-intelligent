import { Panel } from "../layout/Panel.jsx";
import { Button } from "../action/index.js";
import { OnboardingProgress } from "./OnboardingProgress.jsx";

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
        <Panel className="content-card onboarding-card">
          <div className="onboarding-top">
            {brand}
            {themeControl}
          </div>
          <OnboardingProgress title="Ваш первый вход" steps={employeeAccessSteps} currentStep={1} />
          <h1>Ожидается назначение роли</h1>
          <dl className="properties connection-properties employee-access-email">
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
        </Panel>
      </main>
    );
  }

  return (
    <main className="sign-in">
      <Panel className="sign-in-card">
        <div className="onboarding-top">{brand}</div>
        <h1>{inactive ? "Учётная запись неактивна" : "Сервис настраивается"}</h1>
        <p className="muted">
          {inactive
            ? "Обратитесь к администратору системы, чтобы получить доступ."
            : "Рабочее пространство откроется после завершения первичной настройки."}
        </p>
      </Panel>
    </main>
  );
}
