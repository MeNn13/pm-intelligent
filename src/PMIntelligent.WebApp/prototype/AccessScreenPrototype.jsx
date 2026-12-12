// Throwaway prototype: can a new employee take a useful next step while waiting for a role?
import { Button, Glass, Modal } from "glisse";
import { useCallback, useEffect, useState } from "react";
import "./access-screen-prototype.css";

const names = { A: "Запрос доступа", B: "План первого входа" };
const email = "new.employee@example.com";
const request = `Здравствуйте! Назначьте, пожалуйста, роль в PM Intelligent для ${email}, чтобы я мог открыть проекты и задачи.`;

export function readAccessVariant() {
  if (!import.meta.env.DEV) return null;
  const variant = new URLSearchParams(location.search).get("variant");
  return variant === "A" || variant === "B" ? variant : null;
}

function VariantA({ onExit }) {
  const [copyStatus, setCopyStatus] = useState("");

  async function copyRequest() {
    try {
      await navigator.clipboard.writeText(request);
      setCopyStatus("Запрос скопирован");
    } catch {
      setCopyStatus("Выделите и скопируйте текст запроса вручную");
    }
  }

  return (
    <>
      <h1>Запросите доступ к рабочему пространству</h1>
      <p className="muted">
        Вы вошли как {email}. Отправьте запрос администратору PM Intelligent через рабочий чат.
        После назначения роли проекты откроются автоматически.
      </p>
      <blockquote>{request}</blockquote>
      <div className="access-prototype-actions">
        <Button variant="filled" onClick={copyRequest}>
          Скопировать запрос
        </Button>
        <Button onClick={onExit}>Вернуться ко входу</Button>
      </div>
      <output className="muted">{copyStatus}</output>
    </>
  );
}

function VariantB({ onExit }) {
  const [demoOpen, setDemoOpen] = useState(false);

  return (
    <>
      <h1>Ваш первый вход</h1>
      <div className="access-prototype-plan">
        <ol>
          <li>
            <strong>Вы вошли</strong>
            <span>{email}</span>
          </li>
          <li aria-current="step">
            <strong>Ожидается роль</strong>
            <span>Попросите администратора PM Intelligent назначить вам роль для этой почты.</span>
          </li>
          <li>
            <strong>Откроются проекты и задачи</strong>
            <span>
              Как только администратор назначит роль, рабочее пространство откроется автоматически.
            </span>
          </li>
        </ol>
        <aside>
          <h2>Пока ждёте</h2>
          <p>Посмотрите пример задачи в проекте.</p>
          <Button variant="filled" onClick={() => setDemoOpen(true)}>
            Открыть пример
          </Button>
        </aside>
      </div>
      <Button onClick={onExit}>Вернуться ко входу</Button>
      <Modal open={demoOpen} onOpenChange={setDemoOpen} title="Демо-проект · Личный кабинет">
        <h3>Добавить фильтр по статусу</h3>
        <p>В работе · Спринт 2</p>
        <p>На странице задач можно выбрать статус и увидеть только подходящие задачи.</p>
        <Button onClick={() => setDemoOpen(false)}>К плану первого входа</Button>
      </Modal>
    </>
  );
}

export function AccessScreenPrototype({ initialVariant, brand, themeControl, onExit }) {
  const [variant, setVariant] = useState(initialVariant);

  const cycle = useCallback(() => {
    const next = variant === "A" ? "B" : "A";
    const url = new URL(location.href);
    url.searchParams.set("variant", next);
    history.replaceState(null, "", url);
    setVariant(next);
  }, [variant]);

  useEffect(() => {
    function onKeyDown(event) {
      if (event.target.closest?.("input, textarea, [contenteditable], dialog")) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        cycle();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cycle]);

  return (
    <main className="sign-in access-prototype">
      <Glass className={`sign-in-card access-prototype-card access-prototype-${variant}`}>
        <div className="onboarding-top">
          {brand}
          {themeControl}
        </div>
        {variant === "A" ? <VariantA onExit={onExit} /> : <VariantB onExit={onExit} />}
      </Glass>
      <nav className="access-prototype-switcher" aria-label="Варианты прототипа">
        <Button size="sm" onClick={cycle} aria-label="Предыдущий вариант">
          ←
        </Button>
        <span aria-live="polite">
          {variant} · {names[variant]}
        </span>
        <Button size="sm" onClick={cycle} aria-label="Следующий вариант">
          →
        </Button>
      </nav>
    </main>
  );
}
