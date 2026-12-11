import {
  Button,
  SegmentedControl,
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from "glisse";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  getIssue,
  getProduct,
  listIssues,
  listProductMemberships,
  type IssueDetail,
  type IssueState,
  type ProductConnection,
} from "../../../shared/api";
import { productErrorMessage } from "../../../entities/product";
import ProductAccess from "./ProductAccess";
import IssueEditor from "./IssueEditor";
import "./styles.css";

type IssuesView = { type: "issues"; state: IssueState; page: number };
export type ProductView =
  | { type: "connection" }
  | { type: "access" }
  | { type: "issue"; number: number }
  | IssuesView;

type ReadResponse<T> =
  | { status: 200; data: T }
  | { status: 0 | 400 | 401 | 403 | 404 | 409 | 502; data?: unknown };

function ProductRequest<T>({
  read,
  fallback,
  children,
}: {
  read: (signal: AbortSignal) => Promise<ReadResponse<T>>;
  fallback: string;
  children: (data: T) => ReactNode;
}) {
  const [response, setResponse] = useState<ReadResponse<T>>();
  useEffect(() => {
    const controller = new AbortController();
    read(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setResponse(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setResponse({ status: 0 });
      });
    return () => controller.abort();
  }, [read]);

  if (!response) return <output>Загрузка…</output>;
  return response.status === 200 ? (
    children(response.data)
  ) : (
    <p role="alert">{productErrorMessage(response, fallback)}</p>
  );
}

export default function ProductPage({ id, view }: { id: string; view: ProductView }) {
  const [revision, setRevision] = useState(0);
  const read = useCallback((signal: AbortSignal) => getProduct(id, { signal }), [id]);
  return (
    <ProductRequest key={revision} read={read} fallback="Не удалось загрузить продукт.">
      {(product) => (
        <ProductDetails
          product={product}
          view={view}
          refreshAccess={() => setRevision((value) => value + 1)}
        />
      )}
    </ProductRequest>
  );
}

function ProductDetails({
  product,
  view,
  refreshAccess,
}: {
  product: ProductConnection;
  view: ProductView;
  refreshAccess: () => void;
}) {
  const base = `#products/${product.id}`;
  const issues = view.type === "issues" || view.type === "issue";
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  const readAccess = useCallback(
    (signal: AbortSignal) => listProductMemberships(product.id, { signal }),
    [product.id],
  );
  return (
    <section aria-labelledby="product-name">
      <h2 id="product-name" tabIndex={-1} ref={heading}>
        {product.name}
      </h2>
      <SidebarProvider className="product-layout" breakpoint={0} shortcut={false}>
        <Sidebar collapsible="none">
          <SidebarContent>
            <nav aria-label="Меню продукта">
              <SidebarGroup>
                <SidebarGroupContent>
                  <SidebarMenu>
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        isActive={issues}
                        render={
                          <a
                            href={`${base}/issues`}
                            aria-label="Задачи"
                            aria-current={issues ? "page" : undefined}
                          />
                        }
                      >
                        Задачи
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        isActive={view.type === "connection"}
                        render={
                          <a
                            href={`${base}/connection`}
                            aria-label="Подключение"
                            aria-current={view.type === "connection" ? "page" : undefined}
                          />
                        }
                      >
                        Подключение
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                    {product.role === "admin" && (
                      <SidebarMenuItem>
                        <SidebarMenuButton
                          isActive={view.type === "access"}
                          render={
                            <a
                              href={`${base}/access`}
                              aria-label="Доступ"
                              aria-current={view.type === "access" ? "page" : undefined}
                            />
                          }
                        >
                          Доступ
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    )}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            </nav>
          </SidebarContent>
        </Sidebar>
        <div className="product-content">
          {view.type === "connection" ? (
            <Connection repositoryUrl={product.repositoryUrl} />
          ) : view.type === "access" ? (
            <>
              <h3>Доступ</h3>
              {product.role === "admin" ? (
                <ProductRequest read={readAccess} fallback="Не удалось загрузить участников.">
                  {(members) => (
                    <ProductAccess
                      id={product.id}
                      initialMembers={members}
                      refreshAccess={refreshAccess}
                    />
                  )}
                </ProductRequest>
              ) : (
                <p role="alert">{productErrorMessage({ status: 403 }, "")}</p>
              )}
            </>
          ) : view.type === "issue" ? (
            <Issue
              key={view.number}
              id={product.id}
              number={view.number}
              canEdit={product.role !== "reader"}
            />
          ) : (
            <Issues id={product.id} base={base} view={view} />
          )}
        </div>
      </SidebarProvider>
    </section>
  );
}

function Connection({ repositoryUrl }: { repositoryUrl?: string }) {
  return (
    <>
      <h3>Подключение</h3>
      {repositoryUrl ? (
        <a href={repositoryUrl}>{repositoryUrl}</a>
      ) : (
        <p>К этому продукту ещё не подключён репозиторий.</p>
      )}
    </>
  );
}

function Issues({
  id,
  base,
  view: { state, page },
}: {
  id: string;
  base: string;
  view: IssuesView;
}) {
  const listUrl = (target: number, status: IssueState = state) =>
    `${base}/issues?state=${status}&page=${target}`;
  return (
    <>
      <h3>Задачи</h3>
      <SegmentedControl
        aria-label="Состояние задач"
        items={[
          { value: "open", label: "Открытые" },
          { value: "closed", label: "Закрытые" },
        ]}
        value={state}
        onValueChange={(value) => {
          window.location.hash = listUrl(1, value === "closed" ? "closed" : "open");
        }}
      />
      <ProductRequest
        key={`${state}/${page}`}
        read={(signal) => listIssues(id, { state, page }, { signal })}
        fallback="Не удалось загрузить задачи."
      >
        {(result) => (
          <>
            {result.issues.length ? (
              <ul>
                {result.issues.map((issue) => (
                  <li key={issue.number}>
                    <a href={`${base}/issues/${issue.number}`}>
                      #{issue.number} {issue.title}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p>На этой странице нет задач.</p>
            )}
            {result.hasNextPage && <a href={listUrl(page + 1)}>Следующая</a>}
          </>
        )}
      </ProductRequest>
      {page > 1 && (
        <p>
          <a href={listUrl(page - 1)}>Предыдущая</a>
        </p>
      )}
    </>
  );
}

function Issue({ id, number, canEdit }: { id: string; number: number; canEdit: boolean }) {
  return (
    <ProductRequest
      read={(signal) => getIssue(id, number, { signal })}
      fallback="Не удалось загрузить задачу."
    >
      {(issue) => <IssueDetails id={id} initialIssue={issue} canEdit={canEdit} />}
    </ProductRequest>
  );
}

function IssueDetails({
  id,
  initialIssue,
  canEdit,
}: {
  id: string;
  initialIssue: IssueDetail;
  canEdit: boolean;
}) {
  const [issue, setIssue] = useState(initialIssue);
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const github = issue.url.startsWith("https://github.com/");

  function close(updated: IssueDetail, saved: boolean) {
    setIssue(updated);
    setEditing(false);
    setStatus(saved ? "Изменения сохранены в GitHub." : "");
    heading.current?.focus();
  }

  return (
    <article>
      <h3 ref={heading} tabIndex={-1}>
        #{issue.number} {issue.title}
      </h3>
      <p>{issue.state === "open" ? "Открыта" : "Закрыта"}</p>
      {editing ? (
        <IssueEditor id={id} issue={issue} onClose={close} />
      ) : (
        <>
          <p className="issue-description">{issue.description || "У задачи нет описания."}</p>
          {github && (
            <dl>
              <dt>Метки</dt>
              <dd>{issue.labels?.join(", ") || "Нет меток"}</dd>
              <dt>Исполнители</dt>
              <dd>{issue.assignees?.join(", ") || "Нет исполнителей"}</dd>
            </dl>
          )}
          {canEdit && github && (
            <Button
              onClick={() => {
                setStatus("");
                setEditing(true);
              }}
            >
              Редактировать задачу
            </Button>
          )}
        </>
      )}
      <p>
        <a href={issue.url}>{github ? "Открыть в GitHub" : "Открыть в GitLab"}</a>
      </p>
      <output>{status}</output>
    </article>
  );
}
