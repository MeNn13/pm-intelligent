import { useState } from "react";
import { Panel } from "../layout/Panel.jsx";
import { Button, Input, TabBar } from "../action/index.js";

const sections = [
  { value: "profile", label: "Профиль" },
  { value: "edit", label: "Редактирование" },
];

export function AccountSettings({ account, onChange, onSignOut, onPassword, passwordChanged }) {
  const [name, setName] = useState(account.name);
  const [section, setSection] = useState("profile");

  return (
    <>
      <TabBar
        className="account-settings-tabs"
        aria-label="Разделы аккаунта"
        items={sections}
        value={section}
        onValueChange={setSection}
      />
      {section === "edit" ? (
        <Panel className="content-card settings-card">
          <h2>Редактирование аккаунта</h2>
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
        </Panel>
      ) : (
        <Panel className="content-card settings-card">
          <h2>Профиль</h2>
          <dl className="properties connection-properties">
            <div>
              <dt>Отображаемое имя</dt>
              <dd>{account.name}</dd>
            </div>
            <div>
              <dt>Почта</dt>
              <dd>{account.email}</dd>
            </div>
          </dl>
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
        </Panel>
      )}
    </>
  );
}
