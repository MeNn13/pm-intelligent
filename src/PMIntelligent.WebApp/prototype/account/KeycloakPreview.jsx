import { useState } from "react";
import { Button, Input, RadioGroup } from "../action/index.js";
import { systemAdminId } from "../participation/participation.js";
import { demoAccounts } from "../data/workspace.js";
import { Panel } from "../layout/Panel.jsx";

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
      <Panel className="sign-in-card">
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
      </Panel>
    </main>
  );
}
