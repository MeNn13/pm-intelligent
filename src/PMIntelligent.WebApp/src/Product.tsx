import {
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
import { useEffect, useState, type ReactNode } from "react";
import {
  getIssue,
  getProduct,
  listIssues,
  type CatalogProduct,
  type IssueState,
} from "./api/generated/client";
import { productErrorMessage } from "./productErrors";

type ReadResponse<T> =
  | { status: 200; data: T }
  | { status: 0 | 400 | 401 | 404 | 409 | 502; data?: unknown };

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

export default function Product({
  product,
  view,
  issueId,
}: {
  product: CatalogProduct;
  view?: string;
  issueId?: string;
}) {
  const base = `#products/${product.id}`;
  const connection = view === "connection";
  return (
    <section aria-labelledby="product-name">
      <h2 id="product-name" tabIndex={-1}>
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
                        isActive={!connection}
                        render={
                          <a
                            href={`${base}/issues`}
                            aria-label="Задачи"
                            aria-current={!connection ? "page" : undefined}
                          />
                        }
                      >
                        Задачи
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        isActive={connection}
                        render={
                          <a
                            href={`${base}/connection`}
                            aria-label="Подключение"
                            aria-current={connection ? "page" : undefined}
                          />
                        }
                      >
                        Подключение
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            </nav>
          </SidebarContent>
        </Sidebar>
        <div className="product-content">
          {connection ? (
            <Connection id={product.id} />
          ) : issueId ? (
            <Issue key={issueId} id={product.id} number={Number(issueId)} />
          ) : (
            <Issues id={product.id} base={base} />
          )}
        </div>
      </SidebarProvider>
    </section>
  );
}

function Connection({ id }: { id: string }) {
  return (
    <>
      <h3>Подключение</h3>
      <ProductRequest
        read={(signal) => getProduct(id, { signal })}
        fallback="Не удалось загрузить подключение."
      >
        {(product) =>
          product.repositoryUrl ? (
            <a href={product.repositoryUrl}>{product.repositoryUrl}</a>
          ) : (
            <p>К этому продукту ещё не подключён репозиторий.</p>
          )
        }
      </ProductRequest>
    </>
  );
}

function Issues({ id, base }: { id: string; base: string }) {
  const query = new URLSearchParams(window.location.hash.split("?")[1]);
  const state: IssueState = query.get("state") === "closed" ? "closed" : "open";
  const requestedPage = Number(query.get("page") ?? 1);
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 2_147_483_647
      ? requestedPage
      : 1;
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

function Issue({ id, number }: { id: string; number: number }) {
  return (
    <ProductRequest
      read={(signal) => getIssue(id, number, { signal })}
      fallback="Не удалось загрузить задачу."
    >
      {(issue) => (
        <article>
          <h3>
            #{issue.number} {issue.title}
          </h3>
          <p>{issue.state === "open" ? "Открыта" : "Закрыта"}</p>
          <p className="issue-description">{issue.description || "У задачи нет описания."}</p>
          <a href={issue.url}>Открыть в GitHub</a>
        </article>
      )}
    </ProductRequest>
  );
}
