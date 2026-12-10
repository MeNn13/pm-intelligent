import { Toolbar } from "glisse";
import { useEffect, useRef, useState } from "react";
import type { CatalogProduct } from "./api/generated/client";
import AddProduct from "./AddProduct";
import Product, { type ProductView } from "./Product";

function parseProductView(segments: string[], query: string | undefined): ProductView | undefined {
  const [view, issueId, extra] = segments;
  if (extra !== undefined) return;
  if (view === "connection" && issueId === undefined) return { type: "connection" };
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

export default function Catalog({ products: initialProducts }: { products: CatalogProduct[] }) {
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
  const product =
    root === "#products" ? products.find((entry) => entry.id === productId) : undefined;
  const view = product ? parseProductView(segments, query) : undefined;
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
          <AddProduct
            onCreated={(created) => {
              setProducts((current) =>
                [...current, created].sort((a, b) => a.name.localeCompare(b.name)),
              );
              if (window.location.hash === "#products/new") {
                window.location.hash = `products/${created.id}/issues`;
              }
            }}
          />
        ) : product && view ? (
          <Product key={product.id} product={product} view={view} />
        ) : productId ? (
          <section>
            <h2 tabIndex={-1}>Продукт недоступен</h2>
          </section>
        ) : (
          <section aria-labelledby="products">
            <h2 id="products" tabIndex={-1}>
              Все продукты
            </h2>
            {products.length === 0 ? (
              <p>У вас пока нет доступных продуктов.</p>
            ) : (
              <ul>
                {products.map((entry) => (
                  <li key={entry.id}>
                    <a href={`#products/${entry.id}/issues`}>{entry.name}</a>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </>
  );
}
