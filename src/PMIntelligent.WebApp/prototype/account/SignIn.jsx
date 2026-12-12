import { Panel } from "../layout/Panel.jsx";
import { Button } from "../action/index.js";

export function SignIn({ brand, themeControl, onContinue, onDemo }) {
  return (
    <main className="sign-in">
      <Panel className="sign-in-card">
        <div className="onboarding-top">
          {brand}
          {themeControl}
        </div>
        <h1>Вход в рабочее пространство</h1>
        <p className="muted">Войдите со своей учётной записью Keycloak.</p>
        <div className="actions">
          <Button size="sm" variant="filled" onClick={onContinue}>
            Войти через Keycloak
          </Button>
          <Button size="sm" onClick={onDemo}>
            Войти с демо-данными
          </Button>
        </div>
      </Panel>
    </main>
  );
}
