import { Toolbar } from "glisse";
import { useEffect, useRef, useState } from "react";
import type { CatalogProduct } from "./api/generated/client";
import AddProduct from "./AddProduct";
import Product from "./Product";

export default function Catalog({ products: initialProducts }: { products: CatalogProduct[] }) {
  const [products, setProducts] = useState(initialProducts);
  const [route, setRoute] = useState(window.location.hash);
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function navigate() {
      setRoute(window.location.hash);
    }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  useEffect(() => {
    if (route) content.current?.querySelector("h2")?.focus();
  }, [route]);

  const [, productId, view, issueId] = route.split("/");
  const product = products.find((entry) => entry.id === productId);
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
        {route === "#products/new" ? (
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
        ) : product ? (
          <Product key={product.id} product={product} view={view} issueId={issueId} />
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
