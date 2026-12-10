import { Toolbar } from "glisse";
import type { CatalogProduct } from "./api/generated/client";

export default function Catalog({ products }: { products: CatalogProduct[] }) {
  return (
    <>
      <nav aria-label="Главное меню">
        <Toolbar items={[[{ label: "Все продукты", href: "#products" }]]} />
      </nav>
      <section aria-labelledby="products">
        <h2 id="products" tabIndex={-1}>
          Все продукты
        </h2>
        {products.length === 0 ? (
          <p>У вас пока нет доступных продуктов.</p>
        ) : (
          <ul>
            {products.map((product) => (
              <li key={product.id}>{product.name}</li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
