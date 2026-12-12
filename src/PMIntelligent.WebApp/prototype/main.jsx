import {
  Button,
  Checkbox,
  Combobox,
  Glass,
  Input,
  Menu,
  Modal,
  ScrollArea,
  SegmentedControl,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  Toolbar,
  ToolbarTitle,
  useSidebar,
} from "glisse";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { AccessScreenPrototype, readAccessVariant } from "./AccessScreenPrototype.jsx";
import { Backdrop } from "./Backdrop.jsx";
import { GitIcon, GitProviderIcon } from "./GitIcon.jsx";
import { IssueList } from "./IssueList.jsx";
import { Sprint } from "./Sprint.jsx";
import { Avatar, Tags, TaskDragProvider } from "./TaskControls.jsx";
import {
  AccountSettings,
  EmployeeAccessScreen,
  Integrations,
  KeycloakPreview,
  Onboarding,
  SignIn,
} from "./WorkspaceAccount.jsx";
import {
  assignees,
  colors,
  demoAccounts,
  demoToday,
  gitServices,
  labelNames,
  labels,
  products as demoProjects,
  refreshProject,
  statuses,
} from "./workspace.js";
import { ManagerChat, Projects, Settings } from "./WorkspaceViews.jsx";
import { createProduct } from "./productCreation.js";
import { useTaskDialogue } from "./taskDialogue.js";
import { changeNavigation, createNavigation } from "./taskNavigation.js";
import { ParticipationSettings } from "./ParticipationSettings.jsx";
import {
  changeParticipation,
  getParticipation,
  registerEmployee,
  systemAdminId,
} from "./participation.js";
import "./workspace.css";

const viewTitles = {
  projects: "Проекты",
  allIssues: "Задачи",
  issues: "Задачи",
  sprint: "Спринт",
  settings: "Настройки системы",
  account: "Настройки аккаунта",
};

const paths = {
  brand:
    "M7 6h10M5 8v8m2-10a2 2 0 1 0-4 0 2 2 0 1 0 4 0Zm14 0a2 2 0 1 0-4 0 2 2 0 1 0 4 0ZM7 18a2 2 0 1 0-4 0 2 2 0 1 0 4 0Zm2 0h3a7 7 0 0 0 7-7v-1",
  allIssues: "M5 5h14v14H5zM8 9h8m-8 3h8m-8 3h5",
  sidebar: "M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm4 0v14",
  sun: "M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42m0-14.14-1.42 1.42m-11.3 11.3-1.42 1.42M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  moon: "M20.7 14a8.8 8.8 0 0 1-10.7-10.7A8.8 8.8 0 1 0 20.7 14Z",
  edit: "m14 6 4 4M5 19l4.5-1 9.7-9.7a2.8 2.8 0 0 0-4-4L5.5 14Z",
  projects: "M3 8a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z",
  sprint:
    "M6 4v4m12-4v4M3 10h18M6 6h12a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3Zm3 9 2 2 4-4",
  settings: "M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-6 2v4",
  chat: "M12 2v3M5 8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-4l-4 3v-3a3 3 0 0 1-3-3Zm-3 3v4m20-4v4M9 13h.1m5.9 0h.1",
  demo: "m4 20 9-9m-7 5 2 2m4-10 .7-2.3L15 5l-2.3-.7L12 2l-.7 2.3L9 5l2.3.7Zm7 7 .7-2.3L22 12l-2.3-.7L19 9l-.7 2.3L16 12l2.3.7Z",
  back: "m14 6-6 6 6 6",
  forward: "m10 6 6 6-6 6",
  plus: "M12 5v14M5 12h14",
  close: "m7 7 10 10M17 7 7 17",
};

function Icon({ name }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}

const themes = [
  { value: "system", label: "Как в системе" },
  { value: "light", label: "Светлая", icon: "sun" },
  { value: "dark", label: "Тёмная", icon: "moon" },
];

function ThemeControl({ theme, onChange }) {
  const activeIcon = theme === "dark" ? "moon" : "sun";
  return (
    <Menu
      className="theme-control"
      aria-label="Тема оформления"
      data-glisse-refraction="off"
      align="end"
      icon={<Icon name={activeIcon} />}
      items={themes.map(({ value, label, icon }) => ({
        label,
        icon: <Icon name={icon ?? activeIcon} />,
        onSelect: () => onChange(value),
      }))}
    />
  );
}

function Header({
  themeControl,
  chatTriggerRef,
  title,
  titleRef,
  product,
  onCreate,
  onBack,
  onForward,
}) {
  return (
    <header className="workspace-toolbar">
      <Toolbar
        aria-label="Рабочее пространство"
        items={[
          [
            { label: "Назад", icon: <Icon name="back" />, onSelect: onBack, disabled: !onBack },
            {
              label: "Вперёд",
              icon: <Icon name="forward" />,
              onSelect: onForward,
              disabled: !onForward,
            },
          ],
          <div className="workspace-title" key="title">
            {product && <Stamp product={product} />}
            <div className="workspace-title-text">
              <h1 ref={titleRef} tabIndex={-1}>
                {product?.name ?? title}
              </h1>
              {product && (
                <p title={`${product.tracker} · ${product.repository}`} className="git-reference">
                  <GitProviderIcon provider={product.tracker} />
                  <span>
                    {product.tracker} · {product.repository}
                  </span>
                </p>
              )}
            </div>
          </div>,
          <div className="workspace-actions" key="actions">
            {onCreate && (
              <Button
                size="md"
                variant="filled"
                icon={<Icon name="plus" />}
                aria-label="Создать проект"
                title="Создать проект"
                onClick={onCreate}
              />
            )}
            {chatTriggerRef && <span ref={chatTriggerRef} data-task-drop-zone="chat" />}
            {themeControl}
          </div>,
        ]}
      />
    </header>
  );
}

function Stamp({ product }) {
  return (
    <span aria-hidden="true" className={`stamp ${product.color}`}>
      {product.initials}
    </span>
  );
}

function WorkspaceBrand() {
  return (
    <div className="navigation-brand">
      <span className="brand-mark">
        <Icon name="brand" />
      </span>
      <strong>PM Intelligent</strong>
    </div>
  );
}

function WorkspaceNavigation({ view, onSelect, account, isAdmin, hasTasks }) {
  const { open, isMobile, openMobile, setOpenMobile } = useSidebar();
  const menuLabel = (isMobile ? openMobile : open)
    ? "Скрыть боковое меню"
    : "Показать боковое меню";
  return (
    <Sidebar aria-label="Разделы" value={view} onValueChange={onSelect}>
      <SidebarHeader className="navigation-header">
        <WorkspaceBrand />
        <SidebarTrigger
          className="navigation-trigger"
          icon={<Icon name="sidebar" />}
          aria-label={menuLabel}
          title={menuLabel}
        />
      </SidebarHeader>
      <ScrollArea className="navigation-scroll">
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                {[
                  ["projects", "Проекты"],
                  ...(hasTasks
                    ? [
                        ["allIssues", "Задачи"],
                        ["sprint", "Спринт"],
                      ]
                    : []),
                ].map(([value, name]) => (
                  <SidebarMenuItem key={value}>
                    <SidebarMenuButton
                      value={value}
                      isActive={view === value || (value === "allIssues" && view === "issues")}
                      size="lg"
                    >
                      <Icon name={value} />
                      <span>{name}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
      </ScrollArea>
      <SidebarFooter className="navigation-footer">
        <button
          type="button"
          className="navigation-account"
          aria-label="Настройки аккаунта"
          aria-current={view === "account" ? "page" : undefined}
          title={account.name}
          onClick={() => {
            onSelect("account");
            if (isMobile) setOpenMobile(false);
          }}
        >
          <Avatar name={account.name} />
          <strong>{account.name}</strong>
        </button>
        {isAdmin && (
          <Button
            size="sm"
            icon={<Icon name="settings" />}
            aria-label="Настройки"
            title="Настройки"
            aria-pressed={view === "settings"}
            onClick={() => {
              onSelect("settings");
              if (isMobile) setOpenMobile(false);
            }}
          />
        )}
      </SidebarFooter>
    </Sidebar>
  );
}

function Choices({ label, options, selected, onChange }) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="choices">
        {options.map((option) => (
          <label key={option}>
            <Checkbox
              checked={selected.includes(option)}
              onCheckedChange={(checked) =>
                onChange(
                  checked ? [...selected, option] : selected.filter((item) => item !== option),
                )
              }
            />{" "}
            {option}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function IssueEditor({ issue, onSave, onCancel }) {
  const titleField = useRef(null);
  const [draft, setDraft] = useState(() => ({
    title: issue.title,
    description: issue.description,
    state: issue.state,
    label: issue.labels[0],
    assignees: issue.assignees,
  }));
  const title = draft.title.trim();
  const dirty =
    title !== issue.title ||
    draft.description !== issue.description ||
    draft.state !== issue.state ||
    draft.label !== issue.labels[0] ||
    draft.assignees.length !== issue.assignees.length ||
    draft.assignees.some((name) => !issue.assignees.includes(name));
  const canSave = dirty && !!title;
  useEffect(() => titleField.current.focus({ preventScroll: true }), []);

  function updateDraft(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function submit(event) {
    event.preventDefault();
    if (!canSave) return;
    onSave({
      ...issue,
      title,
      description: draft.description,
      state: draft.state,
      labels: [draft.label],
      assignees: draft.assignees,
      updated: "Сегодня",
      updatedOn: demoToday,
    });
  }

  return (
    <div className="issue-editor">
      <Toolbar
        className="editor-toolbar"
        aria-label="Редактирование задачи"
        items={[
          <ToolbarTitle
            key="title"
            title="Редактирование задачи"
            subtitle={
              <span className="git-reference">
                <GitIcon state={issue.state} />#{issue.number}
              </span>
            }
          />,
        ]}
      />
      <ScrollArea bar={48} foot={48} aria-label="Поля задачи" tabIndex={0}>
        <form id="issue-editor" className="editor" onSubmit={submit}>
          <label className="field" htmlFor="edit-title">
            Заголовок
            <Input
              ref={titleField}
              id="edit-title"
              value={draft.title}
              onValueChange={(value) => updateDraft("title", value)}
              required
              pattern={".*\\S.*"}
            />
          </label>
          <label className="field" htmlFor="edit-label">
            Метка Git
            <Combobox
              className={`issue-label-picker ${colors[draft.label] ?? "slate"}`}
              id="edit-label"
              size="sm"
              readOnly
              icon={<GitIcon kind="tag" />}
              value={draft.label}
              onValueChange={(value) => updateDraft("label", value ?? issue.labels[0])}
              items={labels.map((value) => ({ value, label: labelNames[value] }))}
            />
          </label>
          <label className="field" htmlFor="edit-description">
            Описание
            <Glass variant="clear" className="description-field">
              <textarea
                id="edit-description"
                rows={5}
                value={draft.description}
                onChange={(event) => updateDraft("description", event.target.value)}
              />
            </Glass>
          </label>
          <label className="field" htmlFor="edit-state">
            Состояние
            <Combobox
              id="edit-state"
              readOnly
              value={draft.state}
              onValueChange={(value) => updateDraft("state", value ?? issue.state)}
              items={Object.entries(statuses).map(([value, label]) => ({ value, label }))}
            />
          </label>
          <Choices
            label="Исполнители"
            options={assignees}
            selected={draft.assignees}
            onChange={(value) => updateDraft("assignees", value)}
          />
        </form>
      </ScrollArea>
      <Toolbar
        className="editor-toolbar editor-footer"
        aria-label="Действия редактора"
        items={[
          "spacer",
          <Button key="cancel" size="sm" onClick={onCancel}>
            Отмена
          </Button>,
          <Button
            key="save"
            size="sm"
            type="submit"
            form="issue-editor"
            variant="filled"
            disabled={!canSave}
          >
            Сохранить
          </Button>,
        ]}
      />
    </div>
  );
}

function IssueDetails({
  product,
  issue,
  heading,
  editing,
  onEdit,
  onSave,
  onCancel,
  onClose,
  onOpenProject,
}) {
  return (
    <aside aria-label="Выбранная задача">
      <Glass variant="clear" className="details-pane">
        <div className="detail-context">
          <span className="git-reference">
            <GitIcon state={issue.state} /> {product.tracker} · #{issue.number}
          </span>
          <Button
            size="sm"
            icon={<Icon name="close" />}
            aria-label="Закрыть панель задачи"
            title="Закрыть панель задачи"
            onClick={onClose}
          />
        </div>
        <h2 tabIndex={-1} ref={heading}>
          {issue.title}
        </h2>
        {onOpenProject && (
          <Button size="sm" onClick={onOpenProject}>
            Открыть проект «{product.name}»
          </Button>
        )}
        <span className={`issue-status ${issue.state}`}>{statuses[issue.state]}</span>
        {editing ? (
          <IssueEditor key={issue.number} issue={issue} onSave={onSave} onCancel={onCancel} />
        ) : (
          <IssueReadout issue={issue} onEdit={onEdit} />
        )}
      </Glass>
    </aside>
  );
}

function IssueReadout({ issue, onEdit }) {
  return (
    <div className="detail-content">
      <h3>Описание</h3>
      <p className="description">{issue.description || "У задачи пока нет описания."}</p>
      <dl className="properties">
        <div>
          <dt>Метки</dt>
          <dd className="tags">
            {issue.labels.length ? <Tags labels={issue.labels} /> : "Нет меток"}
          </dd>
        </div>
        {issue.gitLinks?.length > 0 && (
          <div>
            <dt>Связано в Git</dt>
            <dd className="tags">
              {issue.gitLinks.map(({ kind, label }) => (
                <span key={label} className="tag slate git-reference">
                  <GitIcon kind={kind} />
                  {label}
                </span>
              ))}
            </dd>
          </div>
        )}
        <div>
          <dt>Исполнители</dt>
          <dd>
            {issue.assignees.length
              ? issue.assignees.map((name) => (
                  <span key={name} className="person">
                    <Avatar name={name} />
                    {name}
                  </span>
                ))
              : "Не назначены"}
          </dd>
        </div>
        <div>
          <dt>Обновлено</dt>
          <dd>{issue.updated}</dd>
        </div>
      </dl>
      {onEdit && (
        <div className="actions">
          <Button size="sm" variant="filled" icon={<Icon name="edit" />} onClick={onEdit}>
            Редактировать
          </Button>
        </div>
      )}
    </div>
  );
}

const storagePrefix = "pm-intelligent-prototype:";
const memoryStorage = new Map();
const scheme = matchMedia("(prefers-color-scheme: dark)");
const workspaceStorageKey = `account:${systemAdminId}`;
const previewStorageKey = "setup-preview";
const emptyWorkspace = { ready: false, connections: {}, projects: [], employees: {}, roles: [] };
const settingsSections = [
  { value: "projects", label: "Проекты" },
  { value: "integrations", label: "Интеграции" },
  { value: "participation", label: "Пользователи и роли" },
];
function currentWorkspaceKey() {
  return new URLSearchParams(location.search).get("setup") === "preview"
    ? previewStorageKey
    : workspaceStorageKey;
}
const demoWorkspace = {
  ...demoAccounts.reduce(registerEmployee, emptyWorkspace),
  ready: true,
  projects: demoProjects,
  connections: Object.fromEntries(
    Object.entries(gitServices).map(([service, { account }]) => [
      service,
      { account, checked: "12 дек, 10:15" },
    ]),
  ),
};

function readStorage(key) {
  try {
    return JSON.parse(localStorage.getItem(storagePrefix + key));
  } catch {
    return memoryStorage.get(key) ?? null;
  }
}

function writeStorage(key, value) {
  memoryStorage.set(key, value);
  try {
    localStorage.setItem(storagePrefix + key, JSON.stringify(value));
  } catch {
    // The prototype still works in memory when the browser blocks storage.
  }
}

function App() {
  const [accessVariant, setAccessVariant] = useState(readAccessVariant);
  const [mode, setMode] = useState(() => {
    const saved = readStorage("theme");
    return themes.some(({ value }) => value === saved) ? saved : "system";
  });
  const [systemDark, setSystemDark] = useState(scheme.matches);
  const theme = mode === "system" ? (systemDark ? "dark" : "light") : mode;
  const [provider, setProvider] = useState(null);
  const [registeredAccounts, setRegisteredAccounts] = useState(
    () => readStorage("keycloak-accounts") ?? [],
  );
  const [session, setSession] = useState(null);
  const [data, setData] = useState(null);
  const [passwordChanged, setPasswordChanged] = useState(false);
  const account = session?.account;
  const workspaceKey = session?.key;
  const themeControl = <ThemeControl theme={theme} onChange={setMode} />;
  const participation = data && account ? getParticipation(data, account.id) : null;
  const needsSetup = !!participation?.isAdmin && !data.ready;
  const canEnter = !!data?.ready && (participation?.isAdmin || !!participation?.role);

  useEffect(() => {
    const update = (event) => setSystemDark(event.matches);
    scheme.addEventListener("change", update);
    return () => scheme.removeEventListener("change", update);
  }, []);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => writeStorage("theme", mode), [mode]);
  function registerIdentity(name, email) {
    if (!name || !email) return { error: "Укажите имя и корпоративную почту." };
    const saved = readStorage("keycloak-accounts") ?? registeredAccounts;
    if (
      [...demoAccounts, ...saved].some(
        (identity) => identity.email.toLowerCase() === email.toLowerCase(),
      )
    ) {
      return { error: "Учётная запись с такой почтой уже есть." };
    }
    const identity = { id: crypto.randomUUID(), name, email };
    const next = [...saved, identity];
    writeStorage("keycloak-accounts", next);
    setRegisteredAccounts(next);
    return { account: identity };
  }

  useEffect(() => {
    if (!workspaceKey) return;

    function syncWorkspace(event) {
      if (event.key !== storagePrefix + workspaceKey || !event.newValue) return;
      const saved = readStorage(workspaceKey);
      if (saved) setData(saved);
    }

    window.addEventListener("storage", syncWorkspace);
    return () => window.removeEventListener("storage", syncWorkspace);
  }, [workspaceKey]);

  function signIn(identity, demo = false) {
    const key = demo ? "demo" : currentWorkspaceKey();
    const name = readStorage(`profile:${identity.id}`) ?? identity.name;
    const defaults = demo ? demoWorkspace : emptyWorkspace;
    const saved = { ...defaults, ...readStorage(key) };
    const { project: firstProject, projects, ...workspace } = saved;
    const restoredProjects =
      firstProject &&
      !projects.some(({ repositoryUrl }) => repositoryUrl === firstProject.repositoryUrl)
        ? [...projects, firstProject]
        : projects;

    const next = registerEmployee(
      { ...workspace, projects: restoredProjects.map(refreshProject) },
      identity,
    );
    writeStorage(key, next);
    setData(next);
    setSession({ key, demo, account: { ...identity, name } });
    setProvider(null);
  }

  function startSetupPreview(identity) {
    const url = new URL(location.href);
    url.searchParams.set("setup", "preview");
    history.replaceState(null, "", url);
    writeStorage(previewStorageKey, emptyWorkspace);
    signIn(identity);
  }

  function signOut() {
    setSession(null);
    setData(null);
    setPasswordChanged(false);
    setProvider(null);
  }

  function updateWorkspace(update) {
    const current = readStorage(workspaceKey) ?? data;
    const next = update(current);
    if (next !== current) writeStorage(workspaceKey, next);
    setData(next);
    return next !== current;
  }

  function manageParticipation(action) {
    const current = readStorage(workspaceKey) ?? data;
    const result = changeParticipation(current, account.id, action);
    if (result.workspace) writeStorage(workspaceKey, result.workspace);
    setData(result.workspace ?? current);
    return result;
  }

  function createWorkspaceProduct(draft) {
    let result;
    updateWorkspace((current) => {
      result = createProduct(current, draft);
      return result.workspace ?? current;
    });
    return result;
  }

  function saveIntegration(service, integration) {
    updateWorkspace((current) => ({
      ...current,
      connections: { ...current.connections, [service]: integration },
    }));
  }

  if (accessVariant) {
    return (
      <AccessScreenPrototype
        initialVariant={accessVariant}
        brand={<WorkspaceBrand />}
        themeControl={themeControl}
        onExit={() => {
          const url = new URL(location.href);
          url.searchParams.delete("variant");
          history.replaceState(null, "", url);
          setAccessVariant(null);
        }}
      />
    );
  }

  return (
    <>
      {(canEnter || needsSetup) && !provider && <Backdrop theme={theme} />}
      {!provider && !account && (
        <SignIn
          brand={<WorkspaceBrand />}
          themeControl={themeControl}
          configuring={!readStorage(currentWorkspaceKey())?.ready}
          onContinue={() => {
            setRegisteredAccounts(readStorage("keycloak-accounts") ?? registeredAccounts);
            setProvider("login");
          }}
          onDemo={() => signIn(demoAccounts[0], true)}
        />
      )}
      {provider === "login" && (
        <KeycloakPreview
          themeControl={themeControl}
          accounts={[...demoAccounts, ...registeredAccounts]}
          onComplete={signIn}
          onPreview={startSetupPreview}
          onRegister={registerIdentity}
          onCancel={() => setProvider(null)}
        />
      )}
      {needsSetup && (
        <Onboarding
          brand={<WorkspaceBrand />}
          themeControl={themeControl}
          data={data}
          onChange={updateWorkspace}
          onCreateProduct={createWorkspaceProduct}
          onSaveIntegration={saveIntegration}
          onManageParticipation={manageParticipation}
          onSignOut={signOut}
          demoIcon={<Icon name="demo" />}
        />
      )}
      {account && !needsSetup && !canEnter && (
        <EmployeeAccessScreen
          brand={<WorkspaceBrand />}
          themeControl={themeControl}
          account={account}
          inactive={!participation.active}
          configuring={!!participation.role && !data.ready}
          onSignOut={signOut}
        />
      )}
      {canEnter && (
        <div hidden={provider === "password"}>
          <WorkspaceSession
            key={JSON.stringify([workspaceKey, account.id])}
            themeControl={themeControl}
            participation={participation}
            readParticipation={() =>
              getParticipation(readStorage(workspaceKey) ?? data, account.id)
            }
            account={account}
            data={data}
            onChange={updateWorkspace}
            onCreateProduct={createWorkspaceProduct}
            onSaveIntegration={saveIntegration}
            onManageParticipation={manageParticipation}
            demo={session.demo}
            onAccountChange={(next) => {
              writeStorage(`profile:${next.id}`, next.name);
              setSession((current) => ({ ...current, account: next }));
            }}
            onSignOut={signOut}
            onPassword={() => {
              setPasswordChanged(false);
              setProvider("password");
            }}
            passwordChanged={passwordChanged}
          />
        </div>
      )}
      {provider === "password" && (
        <KeycloakPreview
          password
          themeControl={themeControl}
          onComplete={() => {
            setPasswordChanged(true);
            setProvider(null);
          }}
          onCancel={() => setProvider(null)}
        />
      )}
    </>
  );
}

function WorkspaceSession({ readParticipation, ...props }) {
  const taskDialogue = useTaskDialogue(props.participation, readParticipation);
  return (
    <Workspace
      {...props}
      key={JSON.stringify(props.participation.role)}
      taskDialogue={taskDialogue}
    />
  );
}

function Workspace({
  themeControl,
  account,
  participation,
  demo,
  data,
  onChange,
  onCreateProduct,
  onSaveIntegration,
  onManageParticipation,
  onAccountChange,
  onSignOut,
  onPassword,
  passwordChanged,
  taskDialogue,
}) {
  const { connections } = data;
  const { isAdmin, products, taskProducts, assistantProducts, canEdit, canAskAbout } =
    participation;
  const assistantTaskProducts = taskProducts.filter(canAskAbout);
  const canAsk = (name) => assistantTaskProducts.some((product) => product.name === name);
  const [navigation, setNavigation] = useState(() =>
    createNavigation({
      view: demo || !taskProducts.length ? "projects" : "issues",
      projectName: (taskProducts[0] ?? products[0])?.name,
    }),
  );
  const [creating, setCreating] = useState(false);
  const [chatWidth, setChatWidth] = useState(335);
  const [chatTriggerAnchor, setChatTriggerAnchor] = useState(null);
  const [taskRequest, setTaskRequest] = useState(null);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState("");
  const detailsHeading = useRef(null);
  const taskOrigin = useRef(null);
  const focusIssue = useRef(false);
  const restoreModalFocus = useRef(false);
  const searchField = useRef(null);
  const workspaceTitle = useRef(null);
  const workspaceScroll = useRef(null);
  const route = navigation.entries[navigation.index];
  const { view, projectName, section } = route;
  const { filters, mode: issueMode, task } = navigation;
  const showIssues = view === "issues" || view === "allIssues";
  const inlineDetails = showIssues && issueMode === "list";
  const taskProduct = taskProducts.find(({ name }) => name === task?.projectName);
  const issue = taskProduct?.issues.find(({ number }) => number === task.issueNumber);
  const product = products.find(({ name }) => name === projectName) ?? products[0];
  const canReadProduct = taskProducts.includes(product);
  const assistantContext =
    view === "allIssues" && inlineDetails ? (taskProduct ?? product) : product;
  const requestedProduct = assistantTaskProducts.find(
    ({ repositoryUrl }) => repositoryUrl === taskRequest?.repositoryUrl,
  );
  const assistantProduct =
    requestedProduct ??
    (assistantProducts.includes(assistantContext)
      ? assistantContext
      : view === "issues"
        ? undefined
        : assistantProducts[0]);
  const kanbanKey = JSON.stringify([account.id, view === "issues" ? product?.repositoryUrl : null]);
  const modalIssue = inlineDetails ? undefined : issue;

  useLayoutEffect(() => {
    if (!focusIssue.current || !detailsHeading.current) return;
    focusIssue.current = false;
    const heading = detailsHeading.current;
    heading.focus({ preventScroll: true });
    if (
      getComputedStyle(heading.closest(".workspace-grid")).gridTemplateColumns.split(" ").length ===
      1
    ) {
      heading.scrollIntoView({ block: "start" });
    }
  }, [task]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3800);
    return () => clearTimeout(timer);
  }, [notice]);

  function restoreTaskFocus() {
    const origin = taskOrigin.current;
    taskOrigin.current = null;
    const target =
      origin?.isConnected && origin.getClientRects().length
        ? origin
        : (searchField.current ?? workspaceTitle.current);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "nearest" });
  }

  function updateNavigation(action, origin) {
    const next = changeNavigation(navigation, action);
    if (next === navigation) return;

    const screenChanged = next.entries[next.index] !== route;
    if (screenChanged || next.mode !== issueMode) {
      taskOrigin.current = null;
      focusIssue.current = false;
      restoreModalFocus.current = false;
    } else if (next.task !== task) {
      if (next.task) {
        taskOrigin.current = origin;
        focusIssue.current = inlineDetails;
        restoreModalFocus.current = false;
      } else if (modalIssue) {
        restoreModalFocus.current = true;
      } else {
        restoreTaskFocus();
      }
    }

    if (screenChanged) workspaceScroll.current.scrollTop = 0;
    if (screenChanged || next.mode !== issueMode || next.task !== task) {
      setEditing(false);
      setTaskRequest(null);
    }
    setNavigation(next);
  }

  function navigate(screen) {
    updateNavigation({ type: "openScreen", screen });
  }

  function openProject(name) {
    if (products.some((product) => product.name === name)) {
      navigate({ view: "issues", projectName: name });
    }
  }

  function createProject(draft) {
    const result = onCreateProduct(draft);
    const { product: project } = result;
    if (!project) return result;

    navigate({ view: "issues", projectName: project.name });
    setNotice("Проект создан в прототипе.");
    return result;
  }

  function askAboutTask(name, number) {
    const source = assistantTaskProducts.find((item) => item.name === name);
    if (source && taskDialogue.attachTask(source.repositoryUrl, number)) {
      setTaskRequest({ repositoryUrl: source.repositoryUrl });
    }
  }

  function openSettings(name) {
    navigate({ view: "settings", projectName: name });
  }

  function openSystemSettings(section) {
    navigate({ view: "settings", projectName, section });
  }

  function selectIssue(name, number, origin) {
    updateNavigation(
      { type: "selectTask", task: { projectName: name, issueNumber: number } },
      origin,
    );
  }

  function closeDetails() {
    updateNavigation({ type: "closeTask" });
  }

  function closeEditor() {
    setEditing(false);
    detailsHeading.current?.focus();
  }

  function saveIssue(name, updated) {
    const saved = onChange((workspace) => {
      const current = getParticipation(workspace, account.id);
      if (!current.canEdit(current.taskProducts.find((product) => product.name === name))) {
        return workspace;
      }

      const projects = workspace.projects.map((item) =>
        item.name === name
          ? {
              ...item,
              issues: item.issues.map((entry) =>
                entry.number === updated.number
                  ? {
                      ...updated,
                      completedBy:
                        updated.state === "closed"
                          ? (entry.completedBy ?? account.name)
                          : undefined,
                    }
                  : entry,
              ),
            }
          : item,
      );
      return { ...workspace, projects };
    });
    if (saved) setNotice("Изменения сохранены в прототипе.");
  }

  return (
    <TaskDragProvider onDrop={askAboutTask} canAsk={canAsk}>
      <div className="workspace-frame" style={{ "--chat-preferred-width": `${chatWidth}px` }}>
        <SidebarProvider className="workspace" breakpoint={860}>
          <div className="workspace-toolbar-backdrop" aria-hidden="true" />
          <WorkspaceNavigation
            view={view}
            account={account}
            isAdmin={isAdmin}
            hasTasks={isAdmin || !!taskProducts.length}
            onSelect={(next) => {
              if (next !== view) navigate({ view: next, projectName });
            }}
          />
          <SidebarInset className="workspace-main">
            <Header
              themeControl={themeControl}
              chatTriggerRef={assistantProduct ? setChatTriggerAnchor : undefined}
              title={viewTitles[view]}
              titleRef={workspaceTitle}
              product={view === "issues" ? product : undefined}
              onCreate={
                isAdmin && view === "projects"
                  ? () =>
                      Object.keys(connections).length
                        ? setCreating(true)
                        : openSystemSettings("integrations")
                  : undefined
              }
              onBack={
                navigation.index > 0
                  ? () => updateNavigation({ type: "moveHistory", offset: -1 })
                  : undefined
              }
              onForward={
                navigation.index < navigation.entries.length - 1
                  ? () => updateNavigation({ type: "moveHistory", offset: 1 })
                  : undefined
              }
            />
            <div className="workspace-scroll" ref={workspaceScroll}>
              <div className="workspace-page">
                {isAdmin && data.ready && !data.roles.length && section !== "participation" && (
                  <Glass
                    className="content-card participation-banner participation-callout"
                    role="note"
                  >
                    <div>
                      <strong>Роли ещё не созданы</strong>
                      <p className="muted">
                        Сотрудники увидят рабочее пространство после назначения роли.
                      </p>
                    </div>
                    <Button size="sm" onClick={() => openSystemSettings("participation")}>
                      Перейти к настройкам ролей
                    </Button>
                  </Glass>
                )}
                {view === "projects" && (
                  <>
                    {!products.length && (
                      <Glass className="content-card">
                        <p>
                          {isAdmin ? "Проектов пока нет." : "У вас пока нет доступных проектов."}
                        </p>
                      </Glass>
                    )}
                    <Projects
                      projects={products}
                      projectCatalog={isAdmin ? data.projects : products}
                      connections={isAdmin ? connections : {}}
                      onCreate={createProject}
                      onSelect={openProject}
                      onSettings={isAdmin ? openSettings : undefined}
                      creating={creating}
                      setCreating={setCreating}
                      demoIcon={<Icon name="demo" />}
                    />
                  </>
                )}
                {view === "sprint" && (
                  <Sprint projects={taskProducts} onOpenIssue={selectIssue} onAsk={askAboutTask} />
                )}
                {view === "account" && (
                  <AccountSettings
                    account={account}
                    onChange={onAccountChange}
                    onSignOut={onSignOut}
                    onPassword={onPassword}
                    passwordChanged={passwordChanged}
                  />
                )}
                {isAdmin && view === "settings" && (
                  <>
                    <SegmentedControl
                      className="workspace-settings-tabs"
                      aria-label="Разделы настроек"
                      size="lg"
                      items={settingsSections}
                      value={section ?? "projects"}
                      onValueChange={(next) =>
                        next === "projects" ? openSettings(projectName) : openSystemSettings(next)
                      }
                    />
                    {section === "participation" ? (
                      <ParticipationSettings workspace={data} onAction={onManageParticipation} />
                    ) : section === "integrations" ? (
                      <Integrations
                        connections={connections}
                        projects={products}
                        onConnect={onSaveIntegration}
                      />
                    ) : product ? (
                      <Settings
                        projects={products}
                        project={product}
                        integration={connections[product.tracker]}
                        onSelect={openSettings}
                      />
                    ) : (
                      <Glass className="content-card">
                        <p>У вас пока нет доступных проектов.</p>
                      </Glass>
                    )}
                  </>
                )}
                {view === "issues" && !canReadProduct && product && (
                  <Glass className="content-card">
                    <p>У вас нет разрешения на просмотр задач этого проекта.</p>
                  </Glass>
                )}
                {showIssues && (view === "allIssues" || canReadProduct) && (
                  <div className={issue && inlineDetails ? "workspace-grid" : undefined}>
                    <IssueList
                      key={kanbanKey}
                      projects={view === "issues" ? [product] : taskProducts}
                      allProjects={view === "allIssues"}
                      selected={task}
                      filter={filters.status}
                      setFilter={(value) =>
                        updateNavigation({ type: "setFilter", field: "status", value })
                      }
                      search={filters.search}
                      setSearch={(value) =>
                        updateNavigation({ type: "setFilter", field: "search", value })
                      }
                      projectFilter={filters.project}
                      setProjectFilter={(value) =>
                        updateNavigation({ type: "setFilter", field: "project", value })
                      }
                      onSelect={selectIssue}
                      searchRef={searchField}
                      mode={issueMode}
                      onModeChange={(mode) => updateNavigation({ type: "setMode", mode })}
                      onAsk={askAboutTask}
                      kanbanLayout={data.kanban?.[kanbanKey]}
                      onKanbanLayoutChange={(layout) =>
                        onChange((current) => ({
                          ...current,
                          kanban: { ...current.kanban, [kanbanKey]: layout },
                        }))
                      }
                    />
                    {issue && inlineDetails && (
                      <IssueDetails
                        product={taskProduct}
                        issue={issue}
                        heading={detailsHeading}
                        editing={editing}
                        onEdit={
                          canEdit(taskProduct)
                            ? () => {
                                setNotice("");
                                setEditing(true);
                              }
                            : undefined
                        }
                        onSave={(updated) => {
                          saveIssue(taskProduct.name, updated);
                          closeEditor();
                        }}
                        onCancel={closeEditor}
                        onClose={closeDetails}
                        onOpenProject={
                          view === "allIssues" ? () => openProject(taskProduct.name) : undefined
                        }
                      />
                    )}
                  </div>
                )}
                <footer className="prototype-note">Демо-данные</footer>
              </div>
            </div>
          </SidebarInset>
        </SidebarProvider>
        {assistantProduct && (
          <SidebarProvider
            className="chat-workspace"
            defaultOpen={false}
            breakpoint={1050}
            shortcut={false}
          >
            <ManagerChat
              triggerAnchor={chatTriggerAnchor}
              productName={assistantProduct.name}
              conversation={taskDialogue.conversation(assistantProduct.repositoryUrl)}
              chatIcon={<Icon name="chat" />}
              closeIcon={<Icon name="close" />}
              onResize={setChatWidth}
              taskRequest={requestedProduct ? taskRequest : null}
            />
          </SidebarProvider>
        )}
      </div>
      <Modal
        open={!!modalIssue}
        onOpenChange={(open) => {
          if (!open) closeDetails();
        }}
        onClose={() => {
          if (!restoreModalFocus.current) return;
          restoreModalFocus.current = false;
          restoreTaskFocus();
        }}
        className="workspace-modal"
      >
        <Modal.Header>
          <Modal.Title>{modalIssue?.title}</Modal.Title>
          <Modal.Close size="sm" aria-label="Закрыть" />
        </Modal.Header>
        <Modal.Body>
          {modalIssue && (
            <>
              <div className="modal-issue-context">
                <p className="muted git-reference">
                  <GitIcon state={modalIssue.state} /> {taskProduct.name} · {taskProduct.tracker} ·
                  #{modalIssue.number}
                </p>
                <span className={`issue-status ${modalIssue.state}`}>
                  {statuses[modalIssue.state]}
                </span>
              </div>
              {view === "allIssues" && (
                <Button size="sm" onClick={() => openProject(taskProduct.name)}>
                  Открыть проект «{taskProduct.name}»
                </Button>
              )}
              {editing && canEdit(taskProduct) ? (
                <IssueEditor
                  issue={modalIssue}
                  onSave={(updated) => {
                    saveIssue(taskProduct.name, updated);
                    setEditing(false);
                  }}
                  onCancel={() => setEditing(false)}
                />
              ) : (
                <IssueReadout
                  issue={modalIssue}
                  onEdit={canEdit(taskProduct) ? () => setEditing(true) : undefined}
                />
              )}
            </>
          )}
        </Modal.Body>
      </Modal>
      <div className="notice">
        <Glass variant="clear" className="notice-card" hidden={!notice}>
          <output>{notice}</output>
        </Glass>
      </div>
    </TaskDragProvider>
  );
}

createRoot(document.querySelector("#app")).render(<App />);
