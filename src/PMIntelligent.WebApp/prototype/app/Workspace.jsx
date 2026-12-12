import { useEffect, useRef, useState } from "react";
import { SidebarInset, SidebarProvider } from "glisse";
import { Panel } from "../layout/Panel.jsx";
import { Button, TabBar } from "../action/index.js";
import { WorkspaceHome } from "./WorkspaceHome.jsx";
import { Icon } from "../layout/Icon.jsx";
import { Header } from "../layout/Header.jsx";
import { WorkspaceNavigation } from "../layout/WorkspaceNavigation.jsx";
import { IssueModal } from "../tasks/IssueModal.jsx";
import { IssueReadout } from "../tasks/IssueReadout.jsx";
import { SearchResultModal } from "../layout/SearchResultModal.jsx";
import { ScrollFade } from "../layout/ScrollFade.jsx";
import { AccountSettings } from "../account/AccountSettings.jsx";
import { Integrations } from "../projects/Integrations.jsx";
import { Projects } from "../projects/Projects.jsx";
import { ProductOverview } from "../projects/ProductOverview.jsx";
import { isFinalProduct } from "../projects/productDependencies.js";
import { RepositorySettings } from "../projects/RepositorySettings.jsx";
import { ManagerChat } from "../assistant/ManagerChat.jsx";
import { IssueList } from "../tasks/IssueList.jsx";
import { Sprint } from "../tasks/Sprint.jsx";
import { TaskDragProvider } from "../tasks/TaskControls.jsx";
import { createNavigation, changeNavigation } from "../tasks/taskNavigation.js";
import { useTaskDialogue } from "../assistant/taskDialogue.js";
import { ParticipationSettings } from "../participation/ParticipationSettings.jsx";
import { getParticipation } from "../participation/participation.js";
import { demoToday } from "../data/workspace.js";
import { workspaceSearchEntries } from "./workspaceSearch.js";

const settingsSections = [
  { value: "projects", label: "Проекты" },
  { value: "integrations", label: "Интеграции" },
  { value: "participation", label: "Пользователи и роли" },
];

const viewTitles = {
  home: "Главная",
  assistant: "ИИ-менеджер",
  projects: "Проекты",
  product: "Проект",
  allIssues: "Задачи",
  issues: "Задачи",
  issue: "Задача",
  sprint: "Спринт",
  settings: "Настройки системы",
  account: "Настройки аккаунта",
};

export function WorkspaceSession({ readParticipation, ...props }) {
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
      view: "home",
      projectName: (taskProducts[0] ?? products[0])?.name,
    }),
  );
  const [creating, setCreating] = useState(false);
  const [chatWidth, setChatWidth] = useState(335);
  const [chatTriggerAnchor, setChatTriggerAnchor] = useState(null);
  const [chatPageAnchor, setChatPageAnchor] = useState(null);
  const [chatProjectUrl, setChatProjectUrl] = useState(null);
  const [taskRequest, setTaskRequest] = useState(null);
  const [editing, setEditing] = useState(false);
  const [searchPreview, setSearchPreview] = useState(null);
  const modalDestination = useRef(null);
  const [notice, setNotice] = useState("");
  const taskOrigin = useRef(null);
  const restoreModalFocus = useRef(false);
  const searchField = useRef(null);
  const workspaceTitle = useRef(null);
  const workspaceScroll = useRef(null);
  const globalSearchTrigger = useRef(null);
  const route = navigation.entries[navigation.index];
  const { view, projectName, section } = route;
  const { filters, mode: issueMode, task } = navigation;
  const isProductPage = view === "product";
  const scopedIssues = isProductPage || view === "issues";
  const showIssues = scopedIssues || view === "allIssues";
  const taskProduct = taskProducts.find(({ name }) => name === task?.projectName);
  const modalIssue = taskProduct?.issues.find(({ number }) => number === task.issueNumber);
  const product = products.find(({ name }) => name === projectName) ?? products[0];
  const canReadProduct = taskProducts.includes(product);
  const pageIssue =
    view === "issue" && canReadProduct
      ? product.issues.find(({ number }) => number === route.issueNumber)
      : undefined;
  const businessEligible = !!taskProduct && isFinalProduct(taskProduct, data.projects);
  const assistantContext = view === "allIssues" ? (taskProduct ?? product) : product;
  const requestedProduct = assistantTaskProducts.find(
    ({ repositoryUrl }) => repositoryUrl === taskRequest?.repositoryUrl,
  );
  const assistantProduct =
    requestedProduct ??
    (view === "assistant"
      ? assistantProducts.find(({ repositoryUrl }) => repositoryUrl === chatProjectUrl)
      : undefined) ??
    (assistantProducts.includes(assistantContext)
      ? assistantContext
      : scopedIssues
        ? undefined
        : assistantProducts[0]);
  const kanbanKey = JSON.stringify([account.id, scopedIssues ? product?.repositoryUrl : null]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3800);
    return () => clearTimeout(timer);
  }, [notice]);

  function focusDestination(target) {
    const destination =
      target &&
      workspaceScroll.current?.querySelector(`[data-search-target="${CSS.escape(target)}"]`);
    const node = destination || workspaceTitle.current;
    node?.focus({ preventScroll: true });
    if (destination) destination.scrollIntoView({ block: "center" });
  }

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
      restoreModalFocus.current = false;
    } else if (next.task !== task) {
      if (next.task) {
        taskOrigin.current = origin;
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
      navigate({ view: "product", projectName: name });
    }
  }

  function createProject(draft) {
    const result = onCreateProduct(draft);
    const { product: project } = result;
    if (!project) return result;

    navigate({ view: "product", projectName: project.name });
    setNotice("Проект создан в прототипе.");
    return result;
  }

  function askAboutTask(name, number) {
    askAboutReference(name, { kind: "issue", id: number });
  }

  function askAboutReference(name, reference) {
    const source = assistantTaskProducts.find((item) => item.name === name);
    if (source && taskDialogue.attachReference(source.repositoryUrl, reference)) {
      if (view === "assistant") setChatProjectUrl(source.repositoryUrl);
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

  function openSearchResult(entry) {
    const { task: foundTask } = entry;
    if (foundTask) {
      selectIssue(foundTask.projectName, foundTask.issueNumber, globalSearchTrigger.current);
    } else {
      setSearchPreview(entry);
    }
  }

  function openSearchDestination(entry) {
    modalDestination.current = { projectName, ...entry.screen };
    setSearchPreview(null);
  }

  function openModalDestination(screen) {
    modalDestination.current = screen;
    closeDetails();
  }

  function followModalDestination() {
    const screen = modalDestination.current;
    if (!screen) return false;
    modalDestination.current = null;
    restoreModalFocus.current = false;
    navigate(screen);
    requestAnimationFrame(() => focusDestination(screen.target));
    return true;
  }

  function saveProductSummary(repositoryUrl, summary) {
    const saved = onChange((workspace) => {
      if (!getParticipation(workspace, account.id).isAdmin) return workspace;
      const current = workspace.projects.find((item) => item.repositoryUrl === repositoryUrl);
      if (!current || (current.summary ?? "") === summary) return workspace;
      return {
        ...workspace,
        projects: workspace.projects.map((item) =>
          item === current ? { ...item, summary } : item,
        ),
      };
    });
    if (saved) setNotice("Описание продукта сохранено.");
    return saved;
  }

  function deleteIssue(repositoryUrl, number) {
    const deleted = onChange((workspace) => {
      const current = getParticipation(workspace, account.id);
      const project = current.taskProducts.find((item) => item.repositoryUrl === repositoryUrl);
      if (!current.canEdit(project) || !project.issues.some((issue) => issue.number === number)) {
        return workspace;
      }

      return {
        ...workspace,
        projects: workspace.projects.map((item) =>
          item === project
            ? {
                ...item,
                issues: item.issues.filter((issue) => issue.number !== number),
                deletedIssueNumbers: [...new Set([...(item.deletedIssueNumbers ?? []), number])],
              }
            : item,
        ),
      };
    });
    if (deleted) {
      closeDetails();
      setNotice("Задача удалена из прототипа.");
    }
  }

  function saveIssue(name, number, patch) {
    const saved = onChange((workspace) => {
      const current = getParticipation(workspace, account.id);
      const currentProduct = current.taskProducts.find((item) => item.name === name);
      if (!current.canEdit(currentProduct)) return workspace;
      const entry = currentProduct.issues.find((item) => item.number === number);
      if (!entry || Object.entries(patch).every(([key, value]) => Object.is(entry[key], value))) {
        return workspace;
      }
      const { business, ...fields } = patch;
      const state = fields.state ?? entry.state;
      const businessAllowed = isFinalProduct(currentProduct, workspace.projects);

      const projects = workspace.projects.map((item) =>
        item.repositoryUrl === currentProduct.repositoryUrl
          ? {
              ...item,
              issues: item.issues.map((task) =>
                task.number === number
                  ? {
                      ...task,
                      ...fields,
                      business: businessAllowed ? (business ?? task.business) : false,
                      updated: "Сегодня",
                      updatedOn: demoToday,
                      completedBy:
                        state === "closed" ? (task.completedBy ?? account.name) : undefined,
                    }
                  : task,
              ),
            }
          : item,
      );
      return { ...workspace, projects };
    });
    if (saved) setNotice("Изменения сохранены в прототипе.");
  }

  const changeIssueState =
    modalIssue && canEdit(taskProduct)
      ? (state) => saveIssue(taskProduct.name, modalIssue.number, { state })
      : undefined;

  return (
    <TaskDragProvider
      onDrop={askAboutReference}
      onMove={(name, number, label) =>
        saveIssue(name, number, { labels: [label], state: label === "done" ? "closed" : "open" })
      }
      canAsk={canAsk}
    >
      <div className="workspace-frame" style={{ "--chat-preferred-width": `${chatWidth}px` }}>
        <SidebarProvider className="workspace" breakpoint={860}>
          <ScrollFade className="workspace-toolbar-backdrop" />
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
              chatTriggerRef={
                assistantProduct && view !== "assistant" ? setChatTriggerAnchor : undefined
              }
              title={pageIssue ? `Задача #${pageIssue.number}` : viewTitles[view]}
              titleRef={workspaceTitle}
              product={scopedIssues ? product : undefined}
              repositoryUrl={isProductPage ? product?.repositoryUrl : undefined}
              searchTriggerRef={globalSearchTrigger}
              searchEntries={() =>
                workspaceSearchEntries({
                  participation,
                  workspace: data,
                  account,
                  assistantProject: (canAsk(assistantProduct?.name)
                    ? assistantProduct
                    : assistantTaskProducts[0]
                  )?.name,
                })
              }
              onSearchResult={openSearchResult}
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
                {isAdmin &&
                  data.ready &&
                  !data.roles.length &&
                  section !== "participation" &&
                  view !== "assistant" && (
                    <Panel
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
                    </Panel>
                  )}
                {view === "home" && (
                  <WorkspaceHome
                    account={account}
                    products={products}
                    taskProducts={taskProducts}
                    canUseAssistant={!!assistantProduct}
                    onNavigate={(next) => navigate({ view: next, projectName })}
                    onOpenIssue={selectIssue}
                  />
                )}
                {view === "assistant" && <div ref={setChatPageAnchor} />}
                {view === "projects" && (
                  <>
                    {!products.length && (
                      <Panel className="content-card">
                        <p>
                          {isAdmin ? "Проектов пока нет." : "У вас пока нет доступных проектов."}
                        </p>
                      </Panel>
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
                    <TabBar
                      className="workspace-settings-tabs"
                      aria-label="Разделы настроек"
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
                      <RepositorySettings
                        projects={products}
                        project={product}
                        integration={connections[product.tracker]}
                        onSelect={openSettings}
                      />
                    ) : (
                      <Panel className="content-card">
                        <p>У вас пока нет доступных проектов.</p>
                      </Panel>
                    )}
                  </>
                )}
                {isProductPage && product && (
                  <ProductOverview
                    product={product}
                    canReadTasks={canReadProduct}
                    readableProjects={taskProducts}
                    onSaveSummary={
                      isAdmin
                        ? (summary) => saveProductSummary(product.repositoryUrl, summary)
                        : undefined
                    }
                    onOpenIssue={selectIssue}
                    onAsk={askAboutTask}
                  />
                )}
                {view === "issue" && (
                  <Panel className="content-card">
                    {pageIssue ? (
                      <>
                        <div className="issue-page-context">
                          <button
                            type="button"
                            className="issue-context-link"
                            onClick={() => openProject(product.name)}
                          >
                            {product.name}
                          </button>
                          {canEdit(product) && (
                            <Button
                              size="sm"
                              icon={<Icon name="edit" />}
                              onClick={(event) => {
                                selectIssue(product.name, pageIssue.number, event.currentTarget);
                                setEditing(true);
                              }}
                            >
                              Редактировать
                            </Button>
                          )}
                        </div>
                        <h2>{pageIssue.title}</h2>
                        <IssueReadout key={pageIssue.sourceKey} issue={pageIssue} />
                      </>
                    ) : (
                      <p>Задача недоступна.</p>
                    )}
                  </Panel>
                )}
                {scopedIssues && !canReadProduct && product && (
                  <Panel className="content-card">
                    <p>У вас нет разрешения на просмотр задач этого проекта.</p>
                  </Panel>
                )}
                {showIssues && (view === "allIssues" || canReadProduct) && (
                  <IssueList
                    key={kanbanKey}
                    projects={scopedIssues ? [product] : taskProducts}
                    showTitle={isProductPage}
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
                    assigneeFilter={filters.assignee}
                    setAssigneeFilter={(value) =>
                      updateNavigation({ type: "setFilter", field: "assignee", value })
                    }
                    onSelect={selectIssue}
                    searchRef={searchField}
                    mode={issueMode}
                    onModeChange={(mode) => updateNavigation({ type: "setMode", mode })}
                    onAsk={askAboutTask}
                    kanbanLayout={data.kanban?.[kanbanKey]}
                    canMoveTask={canEdit}
                    onKanbanLayoutChange={(layout) =>
                      onChange((current) => ({
                        ...current,
                        kanban: { ...current.kanban, [kanbanKey]: layout },
                      }))
                    }
                  />
                )}
                {view !== "assistant" && <footer className="prototype-note">Демо-данные</footer>}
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
              product={assistantProduct}
              projects={assistantProducts}
              onChangeProject={(repositoryUrl) => {
                setTaskRequest(null);
                setChatProjectUrl(repositoryUrl);
              }}
              conversation={taskDialogue.conversation(assistantProduct.repositoryUrl)}
              chatIcon={<Icon name="chat" />}
              closeIcon={<Icon name="close" />}
              onResize={setChatWidth}
              taskRequest={requestedProduct ? taskRequest : null}
              fullPage={view === "assistant"}
              pageAnchor={chatPageAnchor}
              onExpand={() => {
                setChatProjectUrl(assistantProduct.repositoryUrl);
                navigate({ view: "assistant", projectName: assistantProduct.name });
              }}
              onCollapse={() =>
                navigation.index > 0
                  ? updateNavigation({ type: "moveHistory", offset: -1 })
                  : navigate({ view: "home", projectName })
              }
            />
          </SidebarProvider>
        )}
      </div>
      <IssueModal
        issue={modalIssue}
        project={taskProduct}
        businessEligible={businessEligible}
        editing={editing}
        onEdit={canEdit(taskProduct) ? () => setEditing(true) : undefined}
        onSave={(updated) => {
          saveIssue(taskProduct.name, modalIssue.number, updated);
          setEditing(false);
        }}
        onCancel={() => setEditing(false)}
        onStateChange={changeIssueState}
        onDelete={
          changeIssueState
            ? () => deleteIssue(taskProduct.repositoryUrl, modalIssue.number)
            : undefined
        }
        onOpenProject={() =>
          openModalDestination({ view: "product", projectName: taskProduct.name })
        }
        onOpenTask={() =>
          openModalDestination({
            view: "issue",
            projectName: taskProduct.name,
            issueNumber: modalIssue.number,
          })
        }
        onDismiss={closeDetails}
        onClosed={() => {
          if (followModalDestination()) return;
          if (!restoreModalFocus.current) return;
          restoreModalFocus.current = false;
          restoreTaskFocus();
        }}
      />
      <SearchResultModal
        entry={searchPreview}
        onDismiss={() => setSearchPreview(null)}
        onOpen={openSearchDestination}
        onClosed={followModalDestination}
      />
      <div className="notice">
        <Panel className="notice-card" hidden={!notice}>
          <output>{notice}</output>
        </Panel>
      </div>
    </TaskDragProvider>
  );
}
