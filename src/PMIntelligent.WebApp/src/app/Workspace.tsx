import { Toolbar } from "glisse";
import { useEffect, useRef, useState } from "react";
import { AddProductPage } from "../pages/add-product";
import { CatalogPage } from "../pages/catalog";
import { ProductPage, type ProductView } from "../pages/product";
import { listProducts, type CatalogProduct } from "../shared/api";

function parseProductView(segments: string[], query: string | undefined): ProductView | undefined {
  const [view, issueId, extra] = segments;
  if (extra !== undefined) return;
  if (view === "connection" && issueId === undefined) return { type: "connection" };
  if (view === "access" && issueId === undefined) return { type: "access" };
  if (view !== "issues" && view !== undefined) return;
  if (issueId !== undefined) {
    const number = Number(issueId);
    if (/^[1-9]\d*$/.test(issueId) && number <= 2_147_483_647) return { type: "issue", number };
    return;
  }
  const params = new URLSearchParams(query);
  const requestedPage = Number(params.get("page") ?? 1);
  return {
    type: "issues",
    state: params.get("state") === "closed" ? "closed" : "open",
    page:
      Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= 2_147_483_647
        ? requestedPage
        : 1,
  };
}

export default function Workspace({ products: initialProducts }: { products: CatalogProduct[] }) {
  const [products, setProducts] = useState(initialProducts);
  const [route, setRoute] = useState(window.location.hash);
  const [path, query] = route.split("?", 2);
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function navigate() {
      setRoute(window.location.hash);
    }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  useEffect(() => {
    if (path) content.current?.querySelector("h2")?.focus();
  }, [path]);

  const [root, productId, ...segments] = path.split("/");
  useEffect(() => {
    if (productId) return;
    let active: AbortController | undefined;
    function refresh() {
      active?.abort();
      const request = new AbortController();
      active = request;
      listProducts({ signal: request.signal })
        .then((response) => {
          if (!request.signal.aborted && response.status === 200) setProducts(response.data);
        })
        .catch(() => {
          // Keep the current catalog if a refresh fails.
        });
    }

    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      active?.abort();
    };
  }, [path, productId]);
  const view = root === "#products" && productId ? parseProductView(segments, query) : undefined;
  return (
    <>
      <nav aria-label="Главное меню">
        <Toolbar
          items={[
            [
              { label: "Все продукты", href: "#products" },
              { label: "Добавить продукт", href: "#products/new" },
            ],
          ]}
        />
      </nav>
      <div ref={content}>
        {path === "#products/new" ? (
          <AddProductPage
            onCreated={(created) => {
              setProducts((current) =>
                [...current, created].sort((a, b) => a.name.localeCompare(b.name)),
              );
              if (window.location.hash === "#products/new") {
                window.location.hash = `products/${created.id}/issues`;
              }
            }}
          />
        ) : productId && view ? (
          <ProductPage key={path} id={productId} view={view} />
        ) : productId ? (
          <section>
            <h2 tabIndex={-1}>Продукт недоступен</h2>
          </section>
        ) : (
          <CatalogPage products={products} />
        )}
      </div>
    </>
  );
}
