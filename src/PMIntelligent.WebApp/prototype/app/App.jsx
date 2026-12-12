import { useEffect, useLayoutEffect, useState } from "react";
import { WorkspaceSession } from "./Workspace.jsx";
import { Icon } from "../layout/Icon.jsx";
import { themes, ThemeControl } from "../layout/ThemeControl.jsx";
import { WorkspaceBrand } from "../layout/WorkspaceNavigation.jsx";
import { AccessScreenPrototype, readAccessVariant } from "../AccessScreenPrototype.jsx";
import { SignIn } from "../account/SignIn.jsx";
import { KeycloakPreview } from "../account/KeycloakPreview.jsx";
import { EmployeeAccessScreen } from "../account/EmployeeAccessScreen.jsx";
import { Onboarding } from "../account/Onboarding.jsx";
import { Backdrop } from "../layout/Backdrop.jsx";
import {
  systemAdminId,
  getParticipation,
  registerEmployee,
  changeParticipation,
} from "../participation/participation.js";
import { createProduct } from "../projects/productCreation.js";
import {
  demoAccounts,
  gitServices,
  products as demoProjects,
  refreshProject,
} from "../data/workspace.js";

const storagePrefix = "pm-intelligent-prototype:";
const memoryStorage = new Map();
const scheme = matchMedia("(prefers-color-scheme: dark)");
const workspaceStorageKey = `account:${systemAdminId}`;
const previewStorageKey = "setup-preview";
const emptyWorkspace = { ready: false, connections: {}, projects: [], employees: {}, roles: [] };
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

export function App() {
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
    setSession({ key, account: { ...identity, name } });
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
      <Backdrop theme={theme} />
      {!provider && !account && (
        <SignIn
          brand={<WorkspaceBrand />}
          themeControl={themeControl}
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
